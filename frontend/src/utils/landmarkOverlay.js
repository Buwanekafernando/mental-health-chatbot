export function mirrorLandmarkPoint(point, frameWidth) {
  return { x: frameWidth - point.x, y: point.y };
}

export function mirrorFaceBox(box, frameWidth) {
  return { ...box, x: frameWidth - box.x - box.width };
}
