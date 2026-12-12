import { useEffect, useMemo } from 'react'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import type { CarId } from '../cars'

export type Finish = 'gloss' | 'matte' | 'satin'

type CarModelProps = {
  color: string
  finish: Finish
  vehicleId?: CarId
}

// Это реальная glTF-модель Audi A4 B8 из Sketchfab, а не процедурная заглушка.
// Атрибуция: Ruletă, CC BY 4.0 — см. MODEL-LICENSE.md.
const MODEL_URLS: Record<CarId, string> = {
  'audi-a4-b8': '/models/audi-a4-b8/scene.gltf',
  hypercar: '/models/hypercar.glb',
  wedge: '/models/wedge.glb',
  rally: '/models/rally.glb',
}

const surfacePresets: Record<Finish, {
  roughness: number
  metalness: number
  clearcoat: number
  clearcoatRoughness: number
}> = {
  gloss: { roughness: 0.16, metalness: 0.28, clearcoat: 1, clearcoatRoughness: 0.085 },
  satin: { roughness: 0.43, metalness: 0.16, clearcoat: 0.18, clearcoatRoughness: 0.36 },
  matte: { roughness: 0.89, metalness: 0.045, clearcoat: 0, clearcoatRoughness: 1 },
}

export function CarModel({ color, finish, vehicleId = 'audi-a4-b8' }: CarModelProps) {
  const { scene } = useGLTF(MODEL_URLS[vehicleId])

  // Материал плёнки создаётся независимо от оригинальных материалов Audi.
  // Так мы не перекрашиваем фары, шины, стёкла и интерьер.
  const wrapMaterial = useMemo(
    () => new THREE.MeshPhysicalMaterial({
      name: 'DetailVision_body_wrap',
      color: new THREE.Color(color),
      ...surfacePresets[finish],
      side: THREE.FrontSide,
    }),
    [color, finish],
  )

  useEffect(() => () => wrapMaterial.dispose(), [wrapMaterial])

  const model = useMemo(() => {
    // .clone(true) сохраняет геометрию и текстуры, но даёт свою иерархию объектов.
    // Исходные материалы glTF изменять нельзя: useGLTF кеширует файл.
    const clone = scene.clone(true)

    // В исходном Sketchfab-файле продольная ось кузова — Z, передняя часть +Z.
    // Нормализуем модель к размеру сцены и ставим колёса на уровень 0.
    const bounds = new THREE.Box3().setFromObject(clone)
    if (!bounds.isEmpty()) {
      const center = bounds.getCenter(new THREE.Vector3())
      clone.position.set(-center.x, -bounds.min.y, -center.z)
    }

    clone.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return
      const materials = Array.isArray(object.material) ? object.material : [object.material]
      const isBodyMaterial = (name?: string) => Boolean(name && /^(primary|body_wrap)$|(^|[_-])(body|paint|carpaint|shell)([_-]|$)/i.test(name) && !/glass|window|tyre|tire|rubber|wheel|rim|light|trim|interior|grille/i.test(name))
      const isBody = object.name.endsWith('_primary_0') || materials.some(m => isBodyMaterial(m?.name)) || /body_main|body_roof|body_front|rear_lip|rear_wing/i.test(object.name)

      if (isBody) {
        object.material = materials.length === 1
          ? wrapMaterial
          : materials.map(m => isBodyMaterial(m?.name) ? wrapMaterial : m)
      }
      object.castShadow = isBody || object.name.includes('wheel')
      object.receiveShadow = false
    })

    return clone
  }, [scene, wrapMaterial])

  // Размер оригинала: приблизительно 4.56 вдоль Z. Масштаб 1.075 даёт
  // длину 4.9 единицы, близко к прежней демонстрационной сцене.
  const isAudi = vehicleId === 'audi-a4-b8'
  const scale = isAudi ? 4.9 / 4.55695622 : 1

  return (
    <group position={[0, isAudi ? -0.63 : 0, 0]} rotation={[0, Math.PI / 2, 0]} scale={scale}>
      <primitive object={model} />
    </group>
  )
}

useGLTF.preload(MODEL_URLS['audi-a4-b8'])
