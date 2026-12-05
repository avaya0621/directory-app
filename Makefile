.PHONY: test db-up db-down worker-dev

test:
	python3 -m unittest discover -s tests -v
	python3 -m py_compile services/laptop_sync/fetch_pending.py scripts/generate_secrets.py

db-up:
	docker compose up -d postgres

db-down:
	docker compose down

worker-dev:
	cd services/cloudflare_worker && npx wrangler dev
