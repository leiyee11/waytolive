import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from 'motion/react';

export default function HeroDepth({ children }) {
  const reduceMotion = useReducedMotion();
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const x = useSpring(useTransform(pointerX, [-0.5, 0.5], [10, -10]), { stiffness: 120, damping: 22 });
  const y = useSpring(useTransform(pointerY, [-0.5, 0.5], [8, -8]), { stiffness: 120, damping: 22 });
  const rotateX = useSpring(useTransform(pointerY, [-0.5, 0.5], [5, -5]), { stiffness: 120, damping: 22 });
  const rotateY = useSpring(useTransform(pointerX, [-0.5, 0.5], [-5, 5]), { stiffness: 120, damping: 22 });
  const leafX = useTransform(x, (value) => value * -0.5);
  const leafY = useTransform(y, (value) => value * -0.5);
  const leafTwoX = useTransform(x, (value) => value * 0.35);
  const leafTwoY = useTransform(y, (value) => value * 0.35);

  function handlePointerMove(event) {
    if (reduceMotion || event.pointerType !== 'mouse') return;
    const bounds = event.currentTarget.getBoundingClientRect();
    pointerX.set((event.clientX - bounds.left) / bounds.width - 0.5);
    pointerY.set((event.clientY - bounds.top) / bounds.height - 0.5);
  }

  function resetPointer() {
    pointerX.set(0);
    pointerY.set(0);
  }

  const photoPlaneStyle = reduceMotion ? {} : { x, y, z: -28, rotateX, rotateY, scale: 1.06 };
  const orbitStyle = reduceMotion ? {} : { x, y, z: 42, rotateX, rotateY };
  const firstLeafStyle = reduceMotion ? {} : { x: leafX, y: leafY, z: 58 };
  const secondLeafStyle = reduceMotion ? {} : { x: leafTwoX, y: leafTwoY, z: 36 };

  return (
    <div
      className="hero-depth"
      onPointerMove={handlePointerMove}
      onPointerLeave={resetPointer}
    >
      <motion.div className="hero-depth-photo-plane" style={photoPlaneStyle}>
        {children}
      </motion.div>
      <motion.span className="hero-depth-orbit" style={orbitStyle} />
      <motion.span className="hero-depth-leaf hero-depth-leaf-one" style={firstLeafStyle} />
      <motion.span className="hero-depth-leaf hero-depth-leaf-two" style={secondLeafStyle} />
    </div>
  );
}
