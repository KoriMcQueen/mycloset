import { removeBackground } from '@imgly/background-removal';

self.onmessage = async (e: MessageEvent<{ id: number; blob: Blob; publicPath: string }>) => {
  const { id, blob, publicPath } = e.data;
  try {
    const result = await removeBackground(blob, {
      publicPath,
      model: 'isnet_quint8',
      device: 'cpu',
      output: { format: 'image/png' },
      progress: (key, current, total) => {
        if (key.startsWith('fetch:/models')) self.postMessage({ id, progress: current / total });
      },
    });
    self.postMessage({ id, result });
  } catch (error) {
    self.postMessage({ id, error: String(error) });
  }
};
