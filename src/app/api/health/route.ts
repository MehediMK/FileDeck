export const dynamic = 'force-dynamic';

export function GET() {
  return Response.json({
    status: 'ok',
    service: 'filedeck',
    time: new Date().toISOString(),
  });
}
