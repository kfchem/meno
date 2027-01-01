import * as React from "react"
import * as THREE from "three"
import { useThree } from "@react-three/fiber"
import { Line2 } from "three/examples/jsm/lines/Line2.js"
import { LineGeometry } from "three/examples/jsm/lines/LineGeometry.js"
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js"

export type CapJoinLineProps = {
  points: Array<[number, number, number]>
  color?: string
  lineWidth?: number
  cap?: "butt" | "round" | "square"
  join?: "miter" | "round" | "bevel"
  miterLimit?: number
  depthTest?: boolean
  depthWrite?: boolean
  renderOrder?: number
  /** How far it is in view: coming in or going out (1, the default, is fully). */
  opacity?: number
}

export default function CapJoinLine({
  points,
  color = "black",
  lineWidth = 1,
  cap = "butt",
  join = "miter",
  miterLimit = 2,
  depthTest = false,
  depthWrite = false,
  renderOrder = 0,
  opacity = 1,
}: CapJoinLineProps) {
  const { size } = useThree()
  const geom = React.useMemo(() => new LineGeometry(), [])
  // (made once, in the colour it is first given; a new colour is set on it below)
  const firstColor = React.useRef(color)
  const mat = React.useMemo(() => new LineMaterial({ color: new THREE.Color(firstColor.current).getHex() }), [])
  const line = React.useMemo(() => new Line2(geom, mat), [geom, mat])

  // (all of it written in the commit that brings it, as the rest of the drawing is: written after it, a frame drawn between showed the
  // circle where the ring was, and as strong as it was)
  React.useLayoutEffect(() => {
    const flat: number[] = []
    for (const p of points) flat.push(p[0], p[1], p[2])
    geom.setPositions(flat)
    // enable default UVs update if needed
    ;(geom as any).computeBoundingBox?.()
    ;(geom as any).computeBoundingSphere?.()
  }, [geom, points])

  React.useLayoutEffect(() => {
    mat.color = new THREE.Color(color)
  }, [mat, color])

  React.useLayoutEffect(() => {
    // LineMaterial expects resolution in screen pixels
    mat.resolution.set(size.width, size.height)
  }, [mat, size.width, size.height])

  React.useLayoutEffect(() => {
    // linewidth is in screen pixels for LineMaterial
    mat.linewidth = lineWidth
    ;(mat as any).linecap = cap
    ;(mat as any).linejoin = join
    ;(mat as any).miterLimit = miterLimit
    // Drawn in exactly the colour asked for, like every other layer
    mat.toneMapped = false
    mat.depthTest = depthTest
    mat.depthWrite = depthWrite
    mat.needsUpdate = true
  }, [mat, lineWidth, cap, join, miterLimit, depthTest, depthWrite])

  React.useLayoutEffect(() => {
    line.renderOrder = renderOrder
  }, [line, renderOrder])

  React.useLayoutEffect(() => {
    mat.transparent = opacity < 1
    mat.opacity = opacity
    mat.needsUpdate = true
  }, [mat, opacity])

  React.useEffect(() => () => {
    geom.dispose()
    mat.dispose()
  }, [geom, mat])

  return <primitive object={line} />
}

