import { useEffect, useRef, useState } from 'react'
import { errorMessage } from './api'
import { compressImage } from './image'

export interface Photo {
  blob: Blob
  url: string
}

/** A compressed, previewable photo picked from the camera or gallery. */
export function usePhoto() {
  const inputRef = useRef<HTMLInputElement>(null)
  const [photo, setPhoto] = useState<Photo | null>(null)
  const [preparing, setPreparing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Revoke the current preview when the page unmounts (replaced/cleared previews are revoked below).
  const current = useRef<Photo | null>(null)
  useEffect(() => {
    current.current = photo
  })
  useEffect(() => () => { if (current.current) URL.revokeObjectURL(current.current.url) }, [])

  function replace(next: Photo | null) {
    if (photo) URL.revokeObjectURL(photo.url)
    setPhoto(next)
  }

  async function pick(file: File | undefined) {
    if (!file) return
    setError(null)
    setPreparing(true)
    try {
      const blob = await compressImage(file)
      replace({ blob, url: URL.createObjectURL(blob) })
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setPreparing(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  return {
    photo,
    preparing,
    error,
    inputRef,
    pick,
    open: () => inputRef.current?.click(),
    clear: () => {
      replace(null)
      setError(null)
    },
    /** Put back a photo that was handed over but couldn't be sent. */
    restore: (p: Photo) => setPhoto(p),
    /** Hand the photo over (e.g. to a sent message) without revoking its preview URL. */
    take: () => {
      const p = photo
      if (p) setPhoto(null)
      return p
    },
  }
}
