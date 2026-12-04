import { NationalCartProvider } from '@/contexts/NationalCartContext'
import { ESTILOS_NACIONAL } from '@/components/tienda/nacional/estilos'

export default function NacionalLayout({ children }: { children: React.ReactNode }) {
  return (
    <NationalCartProvider>
      <style>{ESTILOS_NACIONAL}</style>
      <div className="nx">{children}</div>
    </NationalCartProvider>
  )
}
