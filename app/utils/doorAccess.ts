export const extraDoorAccessStageLabel = '額外進場或撤場'

const stageOrder = ['進場', '活動', '撤場', extraDoorAccessStageLabel]

export function formatDoorAccessStageLabel(stageLabel: string) {
  const labels = stageLabel.split('／').map((label) => {
    if (label === '退場') return '撤場'
    if (label === '額外進退場') return extraDoorAccessStageLabel
    return label
  })

  const stages = stageOrder.filter(label => labels.includes(label))
  const otherLabels = labels.filter(label => !stageOrder.includes(label))
  return [...stages, ...otherLabels].join('／')
}
