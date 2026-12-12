import { Suspense, useEffect, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { ContactShadows, OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import type { ComponentRef } from 'react'
import type { CarId } from '../cars'
import { CarModel, type Finish } from './CarModel'

type View = 'perspective' | 'front' | 'side' | 'rear'
export type SpinRequest = { id: number; direction: -1 | 1 }

type CarSceneProps = {
  color: string
  finish: Finish
  mode?: 'hero' | 'studio'
  view?: View
  spin?: SpinRequest
  vehicleId?: CarId
}

const ORIGIN = new THREE.Vector3(0, 0.15, 0)
const CAMERAS: Record<View, [number, number, number]> = {
  perspective: [6.6, 2.85, 6.3],
  front: [8.8, 1.7, 0.01],
  side: [0.01, 2.15, 9.4],
  rear: [-8.8, 1.7, 0.01],
}

function CameraControl({
  mode,
  view,
  spin,
}: {
  mode: 'hero' | 'studio'
  view: View
  spin?: SpinRequest
  vehicleId?: CarId
}) {
  const { camera, size } = useThree()
  const ref = useRef<ComponentRef<typeof OrbitControls>>(null)
  const goal = useRef(new THREE.Vector3(...CAMERAS[view]))
  const moving = useRef(false)
  const responsiveFactor = mode === 'studio' && size.width < 680 ? 1.28 : 1

  useEffect(() => {
    goal.current.copy(new THREE.Vector3(...CAMERAS[view]).multiplyScalar(responsiveFactor))
    moving.current = true
  }, [view, responsiveFactor])

  useEffect(() => {
    if (mode !== 'studio' || !spin?.id) return
    const next = camera.position.clone().sub(ORIGIN)
    next.applyAxisAngle(new THREE.Vector3(0, 1, 0), spin.direction * Math.PI / 4)
    goal.current.copy(next.add(ORIGIN))
    moving.current = true
    // spin.id изменяется только при нажатии кнопок поворота.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spin?.id])

  useFrame((_, delta) => {
    if (!moving.current) return
    camera.position.lerp(goal.current, 1 - Math.exp(-5.8 * delta))
    ref.current?.update()
    if (camera.position.distanceTo(goal.current) < 0.025) moving.current = false
  })

  return (
    <OrbitControls
      ref={ref}
      target={[ORIGIN.x, ORIGIN.y, ORIGIN.z]}
      enablePan={false}
      enableDamping
      dampingFactor={0.075}
      autoRotate={false}
      enabled={mode === 'studio'}
      autoRotateSpeed={0.42}
      minDistance={3.5}
      maxDistance={14}
      minPolarAngle={0.15}
      maxPolarAngle={Math.PI / 2.02}
      onStart={() => { moving.current = false }}
    />
  )
}

export function CarScene({ color, finish, mode = 'studio', view = 'perspective', spin, vehicleId = 'audi-a4-b8' }: CarSceneProps) {
  return (
    <Canvas
      camera={{ position: mode === 'studio' ? [6.6, 2.85, 6.3] : [5.2, 2.6, 5.0], fov: mode === 'studio' ? 34 : 32 }}
      shadows
      dpr={[1, 1.6]}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      fallback={<div className="webgl-fallback">Не удалось запустить 3D. Проверь поддержку WebGL.</div>}
    >
      <ambientLight intensity={1.05} />
      <hemisphereLight args={['#d9dce2', '#191c24', 1.45]} />
      <directionalLight position={[6, 9, 7]} intensity={3.1} castShadow shadow-mapSize={[1024, 1024]} />
      <directionalLight position={[-5, 4, -5]} intensity={2.0} color="#d0d5e0" />
      <spotLight position={[0, 8, -2]} angle={0.6} penumbra={1} intensity={2.2} color="#eee8df" />
      <Suspense fallback={null}>
        <CarModel key={vehicleId} color={color} finish={finish} vehicleId={vehicleId} />
      </Suspense>
      <ContactShadows position={[0, vehicleId === 'audi-a4-b8' ? -0.635 : 0, 0]} opacity={0.5} scale={12} blur={2.9} far={5} color="#060913" />
      <CameraControl mode={mode} view={view} spin={spin} />
    </Canvas>
  )
}
