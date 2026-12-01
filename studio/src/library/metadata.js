// Duración y tamaño de LibraryPiece según sus props (calculateMetadata de Remotion).
export const libraryPieceMetadata = ({ props }) => ({
    durationInFrames: Math.max(15, Math.round((props.durationSec || 3) * 30)),
    fps: 30,
    width: props.width || 1080,
    height: props.height || 1920,
});
