export const dynamic = 'force-dynamic';

export function GET() {
  return Response.json({
    status: 'ok',
    service: 'filepolish',
    time: new Date().toISOString(),
  });
}
