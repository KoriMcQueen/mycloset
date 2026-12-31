/** Hands a file to the person: the share sheet on a phone, a download elsewhere. It has to follow a tap: `blocked` means the phone did not count it as one. */
export async function saveFile(file: File): Promise<'saved' | 'stopped' | 'blocked'> {
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); } catch (e) { return (e as Error)?.name === 'NotAllowedError' ? 'blocked' : 'stopped'; }
  } else {
    const url = URL.createObjectURL(file);
    Object.assign(document.createElement('a'), { href: url, download: file.name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
  return 'saved';
}
