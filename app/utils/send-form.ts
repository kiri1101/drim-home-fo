export function sendForm<T>(path: string, form: FormData, progress: (share: number) => void = () => {}, signal?: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest()
    const answer = (): unknown => {
      try {
        return JSON.parse(request.responseText)
      } catch {
        return undefined
      }
    }
    request.open('POST', path)
    request.upload.onprogress = event => progress(event.lengthComputable && event.total > 0 ? event.loaded / event.total : 0)
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) {
        resolve(answer() as T)
      } else {
        reject(Object.assign(new Error('Upload refused'), { statusCode: request.status, data: answer() }))
      }
    }
    request.onerror = () => reject(new Error('Upload interrupted'))
    request.onabort = () => reject(new Error('Upload cancelled'))
    signal?.addEventListener('abort', () => request.abort(), { once: true })
    request.send(form)
  })
}
