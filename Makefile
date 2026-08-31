
# ============================================================
#  PROD stack  (docker-compose.yml)
# ============================================================
COMPOSE     = docker compose -f docker-compose.yml
COMPOSE_DEV = docker compose -f docker-compose.dev.yml

all: up

# start the prod stack.
up: certs
	-$(COMPOSE_DEV) --profile tools down --remove-orphans
	$(COMPOSE) up --build -d

# stop the prod stack: keeps volumes
down:
	$(COMPOSE) down

# quick restart: keeps volumes (DB) and images
re: down up

# remove containers + networks + orphans. Volumes and images are not cleaned.
clean:
	$(COMPOSE) down -v --remove-orphans

# same as clean, plus removes the images built by this compose file
fclean:
	$(COMPOSE) down -v --rmi all --remove-orphans

# full rebuild from scratch.
fclean-re: fclean
	$(MAKE) up

# rebuild prod images without cache
build:
	$(COMPOSE) build --no-cache

# ============================================================
#  DEV stack  (docker-compose.dev.yml)
# ============================================================

# start the dev stack with Vite + Prisma Studio, then seed the 10 dev test users
dev: check-seed-users
	-$(COMPOSE) down --remove-orphans
	$(COMPOSE_DEV) --profile tools up --build -d --remove-orphans --wait
	$(MAKE) seed-dev
	@echo "Access Prisma Studio on http://localhost:5555"

# stop the dev stack, keeps volumes (db + wasm) intact
dev-down:
	$(COMPOSE_DEV) --profile tools down

# rebuild + restart the dev stack without db and wasm kept
dev-re: dev-down dev

# stop the dev stack AND remove volumes (db and wasm)
dev-clean:
	$(COMPOSE_DEV) --profile tools down -v --remove-orphans

# total reset: removes volumes (db + wasm) and dev images, then rebuilds and restarts everything
dev-fclean:
	$(COMPOSE_DEV) --profile tools down -v --rmi all --remove-orphans

# show the state of the dev containers
dev-status:
	$(COMPOSE_DEV) ps -a

# follow the logs of all dev containers live
dev-logs:
	$(COMPOSE_DEV) logs -f

# rebuild dev images without cache
dev-build:
	$(COMPOSE_DEV) build --no-cache


# validate the 10 dev seed users
check-seed-users:
	node scripts/check-seed-users.js


# ============================================================
#  Cross-stack / misc
# ============================================================

# generate the self-signed TLS certs used by nginx
certs:
	./scripts/gen-certs.sh

# stop BOTH stacks (dev + prod), keep volumes + images
down-all:
	-$(COMPOSE_DEV) --profile tools down --remove-orphans
	-$(COMPOSE) down --remove-orphans

# destroy BOTH stacks (dev + prod): containers, volumes, orphans. Images are KEPT
nuke:
	-$(COMPOSE_DEV) --profile tools down -v --remove-orphans
	-$(COMPOSE) down -v --remove-orphans

# destroy both stacks + their images + the build cache.
nuke-hard: nuke
	-$(COMPOSE_DEV) --profile tools down --rmi all
	-$(COMPOSE) down --rmi all
	docker builder prune -f

# show the state of the prod containers (up / exited / restarting...)
status:
	$(COMPOSE) ps -a

# follow the logs of all prod containers live
logs:
	$(COMPOSE) logs -f

TERM = terminator

# open an interactive shell in a PROD container <name>, e.g. make shell-backend
shell-%:
	$(TERM) -e "bash -c '$(COMPOSE) exec -it $* sh; exec bash'"

# open an interactive shell in a DEV container <name>, e.g. make shell-dev-backend
shell-dev-%:
	$(TERM) -e "bash -c '$(COMPOSE_DEV) exec -it $* sh; exec bash'"

# --- Chess bot (Rust engine) ------

BENCH_MAX_DEPTH ?= 12
BENCH_PERFT_DEPTH ?= 5

# run the engine's native benchmarks
bot-bench:
	cd chess-engine && BENCH_MAX_DEPTH=$(BENCH_MAX_DEPTH) BENCH_PERFT_DEPTH=$(BENCH_PERFT_DEPTH) \
		cargo test bench_ --profile bench-native --target x86_64-unknown-linux-gnu -- --ignored --nocapture --test-threads=1

# profile the engine and write chess-engine/flamegraph.svg
bot-flamegraph:
	cd chess-engine && cargo run --profile bench-native --target x86_64-unknown-linux-gnu --bin flamegraph-bench

# run wasm engine and board tests
bot-test:
	cd chess-engine && wasm-pack test --headless --firefox --lib

# --- Prisma ------

# Regenerate the Prisma client ON THE HOST (four our IDEs)
prisma-generate:
	cd backend && npx prisma generate

check-db:
	-$(COMPOSE) down --remove-orphans
	$(COMPOSE_DEV) --profile tools up -d studio
	@echo "Access Prisma Studio on http://localhost:5555"

# apply already created Prisma migrations to the PROD db.
migrate:
	$(COMPOSE) exec backend npx prisma migrate deploy

# create default test users
seed-dev: check-seed-users
	$(COMPOSE_DEV) exec backend node prisma/seed.js

# run when prisma/schema.prisma is modified: creates a new migration.
migrate-dev:
	$(COMPOSE_DEV) exec backend npx prisma migrate dev

# open an interactive psql session on the dev db
db-shell:
	$(COMPOSE_DEV) exec postgres psql -U user -d transcendence_db

# full reset of the dev db (drop + remigrate via Prisma): data lost
db-reset:
	$(COMPOSE_DEV) exec backend npx prisma migrate reset --force

.PHONY: all up certs down re clean fclean fclean-re build \
	dev dev-down dev-re dev-clean dev-fclean dev-status dev-logs dev-build check-seed-users \
	down-all nuke nuke-hard status logs \
	bot-bench bot-flamegraph \
	prisma-generate check-db migrate seed-dev migrate-dev db-shell db-reset
