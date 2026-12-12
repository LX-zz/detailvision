export type CarId = 'audi-a4-b8' | 'hypercar' | 'wedge' | 'rally'

export const CAR_OPTIONS: { id: CarId; name: string; caption: string; baseFactor: number; source: string }[] = [
  { id: 'audi-a4-b8', name: 'Audi A4 B8', caption: 'Серийный седан · 2007–2015', baseFactor: 1, source: 'Ruletă / Sketchfab · CC BY 4.0' },
  { id: 'hypercar', name: 'Hypercar Concept', caption: 'Авторский 3D-концепт · купе', baseFactor: 1.35, source: 'DetailVision procedural demo' },
  { id: 'wedge', name: 'Wedge GT Concept', caption: 'Авторский 3D-концепт · гран-турер', baseFactor: 1.15, source: 'DetailVision procedural demo' },
  { id: 'rally', name: 'Rally-Raid Concept', caption: 'Авторский 3D-концепт · SUV', baseFactor: 1.5, source: 'DetailVision procedural demo' },
]
export const carName = (id: CarId) => CAR_OPTIONS.find(c => c.id === id)?.name ?? id
