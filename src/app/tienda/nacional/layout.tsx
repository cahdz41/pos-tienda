import { NationalCartProvider } from '@/contexts/NationalCartContext'

export default function NacionalLayout({ children }: { children: React.ReactNode }) {
  return <NationalCartProvider>{children}</NationalCartProvider>
}
