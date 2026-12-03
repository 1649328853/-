import type { Attachment } from './types'

export function AttachmentList({
  items,
  onRemove,
}: {
  items: Attachment[]
  onRemove?: (id: string) => void
}) {
  if (items.length === 0) return <p className="hint stay">还没有附件。</p>
  return (
    <div className="attachments" data-testid="attachments">
      <h3>附件</h3>
      {items.map((file) => {
        const image = file.mime.startsWith('image/')
        const video = file.mime.startsWith('video/')
        return (
          <figure key={file.id} className="attachment">
            {image ? <img src={file.url} alt={file.name} data-testid={`image-${file.name}`} /> : null}
            {video ? <video src={file.url} controls data-testid={`video-${file.name}`} /> : null}
            <figcaption>
              <a href={file.url} download={file.name}>
                {file.name}
              </a>
              {onRemove ? (
                <button type="button" className="linkish" onClick={() => onRemove(file.id)}>
                  移除
                </button>
              ) : null}
            </figcaption>
          </figure>
        )
      })}
    </div>
  )
}
