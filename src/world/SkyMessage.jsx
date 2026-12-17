import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import '@fontsource/great-vibes/400.css'
import { live } from '../store'
import { rng } from './terrain'

const _fwd = new THREE.Vector3()

const DOME_RINGS = [
  { count: 10, elevMin: 23, elevMax: 28, dist: 130, w: 38 },
  { count: 12, elevMin: 37, elevMax: 44, dist: 125, w: 34 },
  { count: 10, elevMin: 53, elevMax: 62, dist: 115, w: 30 },
  { count: 6, elevMin: 70, elevMax: 79, dist: 105, w: 26 },
]
const DOME_COUNT = DOME_RINGS.reduce((s, r) => s + r.count, 0)
const DOME_TINTS = ['#fff9ee', '#ffe8f0', '#ffebc2', '#fff4e6']

/** Fills the sky with glowing cursive "i love you gungun" text, keeping a main banner always in front of the camera. */
export default function SkyMessage({ text = 'i love you gungun' }) {
  const hero = useRef()
  const dome = useRef()
  const inst = useRef()

  const { tex, canvas } = useMemo(() => {
    const cv = document.createElement('canvas')
    cv.width = 2048
    cv.height = 512
    const t = new THREE.CanvasTexture(cv)
    t.colorSpace = THREE.SRGBColorSpace
    return { tex: t, canvas: cv }
  }, [])

  const domeGeo = useMemo(() => new THREE.PlaneGeometry(1, 0.25), [])

  useEffect(() => {
    let dead = false
    const draw = () => {
      if (dead) return
      const cx = canvas.getContext('2d')
      cx.clearRect(0, 0, canvas.width, canvas.height)
      cx.font = '165px "Great Vibes"'
      cx.textAlign = 'center'
      cx.textBaseline = 'middle'

      // soft warm dusk halo so bright letters read cleanly against the sunlit sky
      cx.save()
      cx.shadowColor = 'rgba(110, 42, 58, 0.58)'
      cx.shadowBlur = 28
      cx.fillStyle = 'rgba(110, 42, 58, 0.34)'
      cx.fillText(text, canvas.width / 2, canvas.height / 2 + 8)
      cx.restore()

      // luminous ivory-gold main strokes
      cx.save()
      cx.shadowColor = 'rgba(255, 215, 165, 0.92)'
      cx.shadowBlur = 18
      cx.fillStyle = '#fff9ee'
      cx.fillText(text, canvas.width / 2, canvas.height / 2 + 8)
      cx.restore()

      tex.needsUpdate = true
    }

    draw()
    document.fonts.load('165px "Great Vibes"').then(draw)
    return () => {
      dead = true
    }
  }, [canvas, tex, text])

  // Populate the 360-degree sky dome rings facing inward toward the camera.
  useEffect(() => {
    const m = inst.current
    if (!m) return
    const R = rng(143)
    const dummy = new THREE.Object3D()
    const col = new THREE.Color()
    let idx = 0

    DOME_RINGS.forEach((ring, ri) => {
      const azOff = ri * 0.31
      for (let i = 0; i < ring.count; i++) {
        const az = (i / ring.count) * Math.PI * 2 + azOff + (R() - 0.5) * 0.16
        const elDeg = ring.elevMin + R() * (ring.elevMax - ring.elevMin)
        const el = (elDeg * Math.PI) / 180
        const d = ring.dist + (R() - 0.5) * 14
        const cosE = Math.cos(el)

        dummy.position.set(Math.cos(az) * cosE * d, Math.sin(el) * d, Math.sin(az) * cosE * d)
        dummy.lookAt(0, 0, 0)
        dummy.rotateZ((R() - 0.5) * 0.12)
        dummy.scale.setScalar(ring.w * (0.9 + R() * 0.2))
        dummy.updateMatrix()
        m.setMatrixAt(idx, dummy.matrix)

        col.set(DOME_TINTS[Math.floor(R() * DOME_TINTS.length)])
        m.setColorAt(idx, col)
        idx++
      }
    })
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }, [])

  // Priority 1 runs right after CameraDirector so there is zero frame lag.
  useFrame(({ camera }) => {
    if (dome.current) {
      dome.current.position.copy(camera.position)
      dome.current.rotation.y = live.time * 0.012
    }
    const m = hero.current
    if (!m) return
    camera.getWorldDirection(_fwd)
    const fl = Math.hypot(_fwd.x, _fwd.z) || 1
    const hx = _fwd.x / fl
    const hz = _fwd.z / fl
    const dist = 82
    const bob = Math.sin(live.time * 0.55) * 0.55
    m.position.set(
      camera.position.x + hx * dist,
      camera.position.y + 16.5 + Math.max(0, _fwd.y) * 50 + bob,
      camera.position.z + hz * dist
    )
    m.lookAt(camera.position)
  }, 1)

  return (
    <>
      <mesh ref={hero} renderOrder={-2}>
        <planeGeometry args={[52, 13]} />
        <meshBasicMaterial map={tex} transparent depthWrite={false} fog={false} toneMapped={false} />
      </mesh>
      <group ref={dome}>
        <instancedMesh ref={inst} args={[domeGeo, null, DOME_COUNT]} frustumCulled={false} renderOrder={-3}>
          <meshBasicMaterial map={tex} transparent opacity={0.85} depthWrite={false} fog={false} toneMapped={false} />
        </instancedMesh>
      </group>
    </>
  )
}
