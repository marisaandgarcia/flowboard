import { useSignedUrl } from '../useSignedUrl'

interface Props {
  path: string
  alt: string
  draggable?: boolean
}

export default function SignedImage({ path, alt, draggable }: Props) {
  const url = useSignedUrl(path)
  if (!url) return <span className="img-placeholder" aria-hidden="true" />
  return <img src={url} alt={alt} draggable={draggable} />
}
