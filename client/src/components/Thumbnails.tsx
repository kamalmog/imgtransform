interface Props {
  images: string[];
  onRemove?: (index: number) => void;
  emptyHint?: string;
}

export function Thumbnails({ images, onRemove, emptyHint }: Props) {
  return (
    <div className="thumb-strip">
      {images.length === 0 && emptyHint && <span className="muted small">{emptyHint}</span>}
      {images.map((src, i) => (
        <div className="thumb" key={i}>
          <img src={src} alt={`upload ${i + 1}`} />
          {onRemove && (
            <button className="thumb-remove" onClick={() => onRemove(i)} title="Remove">
              ×
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
