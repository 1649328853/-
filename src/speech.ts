const TARGET_RATE = 16000
const MIN_SECONDS = 0.4

export interface Dictation {
  stop(): Promise<Blob | null>
  cancel(): void
}

export function canDictate(): boolean {
  return typeof navigator.mediaDevices?.getUserMedia === 'function' && typeof AudioContext !== 'undefined'
}

export async function startDictation(): Promise<Dictation> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
  })
  const context = new AudioContext()
  if (context.state === 'suspended') await context.resume()
  const source = context.createMediaStreamSource(stream)
  const processor = context.createScriptProcessor(4096, 1, 1)
  const mute = context.createGain()
  mute.gain.value = 0
  const chunks: Float32Array[] = []
  processor.onaudioprocess = (event) => {
    chunks.push(new Float32Array(event.inputBuffer.getChannelData(0)))
  }
  source.connect(processor)
  processor.connect(mute)
  mute.connect(context.destination)

  let settled = false
  let cancelled = false
  const rate = context.sampleRate
  const finish = async (): Promise<Blob | null> => {
    if (settled) return null
    settled = true
    processor.onaudioprocess = null
    source.disconnect()
    processor.disconnect()
    mute.disconnect()
    stream.getTracks().forEach((track) => track.stop())
    await context.close().catch(() => undefined)
    if (cancelled) return null
    const merged = mergeChunks(chunks)
    if (merged.length < rate * MIN_SECONDS) return null
    const spoken = resample(merged, rate, TARGET_RATE)
    if (spoken.length < TARGET_RATE * MIN_SECONDS) return null
    return wavBlob(spoken, TARGET_RATE)
  }

  return {
    stop: finish,
    cancel: () => {
      cancelled = true
      void finish()
    },
  }
}

function mergeChunks(chunks: Float32Array[]): Float32Array {
  const length = chunks.reduce((sum, chunk) => sum + chunk.length, 0)
  const merged = new Float32Array(length)
  let offset = 0
  for (const chunk of chunks) {
    merged.set(chunk, offset)
    offset += chunk.length
  }
  return merged
}

function resample(input: Float32Array, from: number, to: number): Float32Array {
  if (from === to || input.length === 0) return input
  const length = Math.max(1, Math.round((input.length * to) / from))
  const output = new Float32Array(length)
  const ratio = from / to
  const last = input.length - 1
  for (let index = 0; index < length; index += 1) {
    const position = index * ratio
    const left = Math.min(Math.floor(position), last)
    const right = Math.min(left + 1, last)
    const weight = position - left
    output[index] = input[left] * (1 - weight) + input[right] * weight
  }
  return output
}

function wavBlob(samples: Float32Array, rate: number): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2)
  const view = new DataView(buffer)
  writeString(view, 0, 'RIFF')
  view.setUint32(4, 36 + samples.length * 2, true)
  writeString(view, 8, 'WAVE')
  writeString(view, 12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, rate, true)
  view.setUint32(28, rate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  writeString(view, 36, 'data')
  view.setUint32(40, samples.length * 2, true)
  let offset = 44
  for (const sample of samples) {
    const clamped = Math.max(-1, Math.min(1, sample))
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true)
    offset += 2
  }
  return new Blob([buffer], { type: 'audio/wav' })
}

function writeString(view: DataView, offset: number, value: string) {
  for (let index = 0; index < value.length; index += 1) view.setUint8(offset + index, value.charCodeAt(index))
}
