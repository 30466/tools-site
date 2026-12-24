import { ElMessage, ElMessageBox } from 'element-plus'

let alertOpen = false

export function isHttp478(error) {
  const statuses = [
    error?.status, error?.response?.code, error?.response?.status,
    error?.networkDetails?.status, error?.networkDetails?.response?.status
  ]
  if (statuses.some(status => Number(status) === 478)) return true

  const message = [error?.message, error?.reason, error?.error?.message, error?.details].join(' ')
  return /\b(?:HTTP(?:\/\d(?:\.\d)?)?|status(?: code)?)\s*[:=]?\s*478\b/i.test(message)
}

export function reportReplayError(error, label) {
  if (!isHttp478(error)) {
    ElMessage.error(label + '：' + error.message)
    return
  }
  if (alertOpen) return
  alertOpen = true
  ElMessageBox.alert(
    '口袋48 暂时无法提供此内容。录播文件可能已损坏或移除，请稍后重试或选择其他录播。',
    '录播加载失败（HTTP 478）',
    {
      type: 'warning',
      confirmButtonText: '知道了',
      showClose: false,
      closeOnClickModal: false,
      closeOnPressEscape: false
    }
  ).catch(() => {}).finally(() => { alertOpen = false })
}
