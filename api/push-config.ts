interface VercelResponse {
  status: (code: number) => VercelResponse;
  json: (payload: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

export default function handler(_req: unknown, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  const pub = process.env.VAPID_PUBLIC_KEY?.trim();
  const priv = process.env.VAPID_PRIVATE_KEY?.trim();
  if (!pub || !priv) {
    res.status(200).json({ configured: false, publicKey: null });
    return;
  }
  res.status(200).json({ configured: true, publicKey: pub });
}
