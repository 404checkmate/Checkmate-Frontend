/** Blob 을 파일로 저장시킨다 (임시 <a download> 클릭). */
export function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  // revoke 가 클릭보다 먼저 실행되면 사파리에서 다운로드가 취소되므로 한 틱 미룬다
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Content-Disposition 헤더에서 파일명 추출 (RFC5987 filename* 우선). 없으면 null. */
export function filenameFromDisposition(disposition) {
  if (!disposition) return null
  const star = /filename\*=(?:UTF-8'')?([^;]+)/i.exec(disposition)
  if (star) {
    try {
      return decodeURIComponent(star[1].trim().replace(/^"|"$/g, ''))
    } catch {
      /* 잘못 인코딩된 헤더는 아래 plain 필드로 폴백 */
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(disposition)
  return plain ? plain[1].trim() : null
}
