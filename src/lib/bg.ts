import { create } from 'zustand';
import type { Cut } from './cloth.worker';

/** Share of a model downloaded, 0..1. Undefined when nothing is downloading. */
export const useModelProgress = create<{ ratio?: number }>(() => ({}));

type Reply<T> = { id: number; result?: T; error?: string; progress?: number };

const SILENCE_LIMIT = 180_000;
const IDLE_LIMIT = 20_000;

/** Runs one job at a time in a worker of its own. The worker is dropped when idle, because a model holds a lot of memory. */
function helper<T>(make: () => Worker) {
  let worker: Worker | undefined;
  let idle: ReturnType<typeof setTimeout> | undefined;
  let nextId = 0;
  let abort: (() => void) | undefined;
  const stop = () => {
    clearTimeout(idle);
    abort?.();
    worker?.terminate();
    worker = undefined;
    useModelProgress.setState({ ratio: undefined });
  };
  const run = (job: object) => {
    clearTimeout(idle);
    worker ??= make();
    const active = worker;
    const id = nextId++;
    return new Promise<T>((resolve, reject) => {
      let silence: ReturnType<typeof setTimeout>;
      const finish = (done: () => void) => {
        clearTimeout(silence);
        abort = undefined;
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
      const onMessage = ({ data }: MessageEvent<Reply<T>>) => {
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
      // Stopped in the middle, the one who waits has to hear of it.
      abort = () => finish(() => reject(new Error('stopped')));
      active.addEventListener('message', onMessage);
      active.addEventListener('error', onError);
      listen();
      active.postMessage({ id, ...job });
    });
  };
  return { run, stop };
}

const base = () => new URL('./model/', document.baseURI).href;
const background = helper<Blob>(() => new Worker(new URL('./bg.worker.ts', import.meta.url), { type: 'module' }));
const clothes = helper<Cut[]>(() => new Worker(new URL('./cloth.worker.ts', import.meta.url), { type: 'module' }));

// A phone has no room for both models at once, so starting one lets go of the other.
export const removeBg = (blob: Blob) => { clothes.stop(); return background.run({ blob, publicPath: base() }); };
export const stopCutting = () => clothes.stop();
/** The garments a person in the photo wears, each on its own without the person. */
export const cutClothes = (blob: Blob) => { background.stop(); return clothes.run({ blob, base: base() }); };
