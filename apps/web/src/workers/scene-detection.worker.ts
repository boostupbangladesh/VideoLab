/// <reference lib="webworker" />

import { serveSceneDetection, type MessagePortLike } from "@videolab/core/media/scene-detection-worker";

serveSceneDetection(self as unknown as MessagePortLike);

export {};
