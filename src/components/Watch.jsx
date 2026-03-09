import { useRef, useMemo, useEffect } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useFBX } from '@react-three/drei'
import * as THREE from 'three'

const WATCH_URL = '/models/watch.fbx'

function applyColorToMaterial(material, color) {
  if (!material) return
  if (Array.isArray(material)) {
    material.forEach((m) => applyColorToMaterial(m, color))
    return
  }
  material.color?.set(color)
  if (material.emissive) material.emissive.set(color).multiplyScalar(0.15)
  material.needsUpdate = true
}

/** Apply colors from config.partColors to every mesh by name (all parts of the watch) */
function colorizeAllParts(scene, config) {
  if (!scene || !config.partColors || typeof config.partColors !== 'object') return
  const partColors = config.partColors
  scene.traverse((child) => {
    if (!child.isMesh || !child.material) return
    const colorHex = partColors[child.name]
    if (colorHex) {
      applyColorToMaterial(child.material, new THREE.Color(colorHex))
    }
  })
}

export function Watch({ config, rotationY = 0, onPartHover, onPartClick, onLoaded }) {
  const groupRef = useRef(null)
  const lastPartRef = useRef(null)
  let fbx

  try {
    fbx = useFBX(WATCH_URL)
  } catch (e) {
    console.warn('useFBX failed, FBX may not be in public/models/watch.fbx', e)
    return null
  }

  useEffect(() => {
    if (fbx && onLoaded) onLoaded()
  }, [fbx, onLoaded])

  const scene = useMemo(() => {
    if (!fbx) return null
    const clone = fbx.clone()
    clone.traverse((c) => {
      if (c.isMesh && c.material) {
        if (!Array.isArray(c.material)) {
          c.material = c.material.clone()
        } else {
          c.material = c.material.map((m) => m.clone())
        }
      }
    })
    return clone
  }, [fbx])

  // Apply colors to all parts whenever config.partColors changes
  useMemo(() => {
    if (scene && config) colorizeAllParts(scene, config)
  }, [scene, config?.partColors])

  // Raycast-based hover: report which mesh (part) is under the pointer
  useFrame((state) => {
    if (!groupRef.current) return
    const raycaster = state.raycaster
    const pointer = state.pointer
    raycaster.setFromCamera(pointer, state.camera)
    const list = raycaster.intersectObject(groupRef.current, true)
    const hit = list[0]
    const meshName = hit?.object?.name != null ? hit.object.name : null
    if (meshName !== lastPartRef.current) {
      lastPartRef.current = meshName
      onPartHover?.(meshName)
    }
  })

  // Click fallback: when pointer goes down then up over the watch, open panel for hovered part
  const { gl } = useThree()
  const pointerDownPartRef = useRef(null)
  useEffect(() => {
    if (!onPartClick) return
    const el = gl.domElement
    const onDown = () => { pointerDownPartRef.current = lastPartRef.current }
    const onUp = () => {
      if (pointerDownPartRef.current != null) {
        onPartClick(pointerDownPartRef.current)
        pointerDownPartRef.current = null
      }
    }
    el.addEventListener('pointerdown', onDown)
    el.addEventListener('pointerup', onUp)
    return () => {
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointerup', onUp)
    }
  }, [gl.domElement, onPartClick])

  if (!scene) return null

  const handlePointerDown = (e) => {
    e.stopPropagation()
    const name = e.object?.name
    if (name != null) {
      pointerDownPartRef.current = null
      onPartClick?.(name)
    }
  }

  return (
    <group
      ref={groupRef}
      rotation={[0, rotationY, 0]}
      scale={0.02}
      onPointerDown={handlePointerDown}
    >
      <primitive object={scene} />
    </group>
  )
}
