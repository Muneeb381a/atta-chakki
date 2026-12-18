ALTER TABLE "ledger_entries" DROP CONSTRAINT "ledger_type";--> statement-breakpoint
ALTER TABLE "pisai_jobs" ADD COLUMN "from_wallet" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_type" CHECK ("ledger_entries"."type" IN ('deposit','safai_fee_wallet','issue','withdrawal','pisai_wallet','void'));