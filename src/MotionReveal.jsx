import { motion, useReducedMotion } from 'motion/react';

export default function MotionReveal({ children, className = '', delay = 0 }) {
  const reduceMotion = useReducedMotion();
  const canReveal = !reduceMotion && typeof IntersectionObserver !== 'undefined';

  return (
    <motion.div
      className={className}
      initial={canReveal ? { opacity: 0, y: 20 } : false}
      whileInView={canReveal ? { opacity: 1, y: 0 } : undefined}
      viewport={{ once: true, amount: 0.12 }}
      transition={canReveal ? { duration: 0.65, delay, ease: [0.2, 0.65, 0.25, 1] } : { duration: 0 }}
    >
      {children}
    </motion.div>
  );
}
