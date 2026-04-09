# Seided API

## Endpoints

- `GET /api/health`
- `POST /api/analyze`
- `POST /api/waitlist`
- `POST /api/track`
- `GET /api/analytics/summary`
- `POST /api/payments/create-checkout-session`
- `GET /api/reports/sample`

## Analyze request

```bash
curl -X POST http://127.0.0.1:63932/api/analyze \
  -H "Content-Type: application/json" \
  -d '{"input":"412 Magnolia Drive, Auburn, AL 36830","tier":"pro"}'
```

## Waitlist request

```bash
curl -X POST http://127.0.0.1:63932/api/waitlist \
  -H "Content-Type: application/json" \
  -d '{"email":"buyer@example.com","source":"landing_page"}'
```

## Track event request

```bash
curl -X POST http://127.0.0.1:63932/api/track \
  -H "Content-Type: application/json" \
  -d '{"event":"landing_page_viewed","properties":{"page":"landing"}}'
```

## Checkout session request

```bash
curl -X POST http://127.0.0.1:63932/api/payments/create-checkout-session \
  -H "Content-Type: application/json" \
  -d '{"property_input":"412 Magnolia Drive, Auburn, AL 36830","tier":"pro"}'
```

## Env setup

Copy `.env.example` to `.env` and fill required values.
