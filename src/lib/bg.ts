import { create } from 'zustand';

/** Share of the model downloaded, 0..1. Undefined when nothing is downloading. */
export const useModelProgress = create<{ ratio?: number }>(() => ({}));

type Reply = { id: number; result?: Blob; error?: string; progress?: number };

const SILENCE_LIMIT = 180_000;
const IDLE_LIMIT = 20_000;

let worker: Worker | undefined;
let idle: ReturnType<typeof setTimeout> | undefined;
let nextId = 0;

function stop() {
  worker?.terminate();
  worker = undefined;
  useModelProgress.setState({ ratio: undefined });
}

/** One image at a time. The worker is dropped when idle, because the model holds a lot of memory. */
export function removeBg(blob: Blob): Promise<Blob> {
  clearTimeout(idle);
  worker ??= new Worker(new URL('./bg.worker.ts', import.meta.url), { type: 'module' });
  const active = worker;
  const id = nextId++;
  return new Promise<Blob>((resolve, reject) => {
    let silence: ReturnType<typeof setTimeout>;
    const finish = (done: () => void) => {
      clearTimeout(silence);
      active.removeEventListener('message', onMessage);
      active.removeEventListener('error', onError);
      done();
    };
    const fail = (reason: string) => finish(() => { stop(); reject(new Error(reason)); });
    const listen = () => {
      clearTimeout(silence);
      silence = setTimeout(() => fail('timeout'), SILENCE_LIMIT);
    };
    const onError = (e: ErrorEvent) => fail(e.message || 'worker-failed');
    const onMessage = ({ data }: MessageEvent<Reply>) => {
      if (data.id !== id) return;
      listen();
      if (data.progress !== undefined) {
        useModelProgress.setState({ ratio: data.progress < 1 ? data.progress : undefined });
      } else if (data.result) {
        const { result } = data;
        finish(() => { idle = setTimeout(stop, IDLE_LIMIT); resolve(result); });
      } else {
        fail(data.error ?? 'worker-failed');
      }
    };
    active.addEventListener('message', onMessage);
    active.addEventListener('error', onError);
    listen();
    active.postMessage({ id, blob, publicPath: new URL('./model/', document.baseURI).href });
  });
}
