export const start = () => host('sound', 'start', 0); export const volume = v => host('volume', v); export const air = k => host('air', k); export const play = (n, a) => host('sound', n, a ? 1 : 0);
