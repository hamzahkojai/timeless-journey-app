import { findBest } from './chorus';

onmessage = (e: MessageEvent<Float32Array>) => postMessage(findBest(e.data));
