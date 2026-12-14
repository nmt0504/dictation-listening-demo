import { useEffect, useRef } from 'react';
import { mountLab } from './lab/mountLab';

export default function App() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (el) return mountLab(el);
  }, []);

  return <div ref={ref} />;
}
