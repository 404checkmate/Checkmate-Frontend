const ACK_KEY = 'cm_affiliate_disclosure_ack'

/** 사용자가 "다시 보지 않기"로 제휴 고지를 확인했는지 */
export function hasAckedDisclosure() {
  try {
    return localStorage.getItem(ACK_KEY) === '1'
  } catch {
    return false
  }
}

/** "다시 보지 않기" 저장 */
export function markDisclosureAcked() {
  try {
    localStorage.setItem(ACK_KEY, '1')
  } catch {
    // 저장소 접근이 막힌 환경 — 다음에 모달이 다시 뜰 뿐
  }
}
