CREATE TYPE "public"."entry_status" AS ENUM('active', 'void');--> statement-breakpoint
CREATE TYPE "public"."grade" AS ENUM('saaf', 'ghair_saaf');--> statement-breakpoint
CREATE TYPE "public"."rate_kind" AS ENUM('wheat', 'atta', 'safai_fee', 'pisai_saaf', 'pisai_ghair_saaf');--> statement-breakpoint
CREATE SEQUENCE "public"."receipt_j_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE SEQUENCE "public"."receipt_a_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE SEQUENCE "public"."receipt_p_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE SEQUENCE "public"."receipt_w_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"shop_id" integer DEFAULT 1 NOT NULL,
	"action" text NOT NULL,
	"table_name" text NOT NULL,
	"record_id" integer,
	"old_json" jsonb,
	"new_json" jsonb,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cash_entries" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"shop_id" integer DEFAULT 1 NOT NULL,
	"entry_date" date NOT NULL,
	"source" text NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	"ref_table" text NOT NULL,
	"ref_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cash_source" CHECK ("cash_entries"."source" IN ('safai_fee','issue_cash','pisai','void'))
);
--> statement-breakpoint
CREATE TABLE "customers" (
	"id" serial PRIMARY KEY NOT NULL,
	"shop_id" integer DEFAULT 1 NOT NULL,
	"name" text NOT NULL,
	"phone" text,
	"address" text,
	"notes" text,
	"wallet_kg" numeric(12, 3) DEFAULT '0' NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "customers_wallet_not_negative" CHECK ("customers"."wallet_kg" >= 0)
);
--> statement-breakpoint
CREATE TABLE "day_closings" (
	"shop_id" integer DEFAULT 1 NOT NULL,
	"entry_date" date NOT NULL,
	"totals" jsonb NOT NULL,
	"closed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "day_closings_shop_id_entry_date_pk" PRIMARY KEY("shop_id","entry_date")
);
--> statement-breakpoint
CREATE TABLE "deposits" (
	"id" serial PRIMARY KEY NOT NULL,
	"shop_id" integer DEFAULT 1 NOT NULL,
	"receipt_no" text NOT NULL,
	"customer_id" integer NOT NULL,
	"gross_kg" numeric(12, 3) NOT NULL,
	"grade" "grade" NOT NULL,
	"kachra_kg" numeric(12, 3) DEFAULT '0' NOT NULL,
	"net_kg" numeric(12, 3) NOT NULL,
	"safai_rate" numeric(12, 2) DEFAULT '0' NOT NULL,
	"safai_fee" numeric(12, 2) DEFAULT '0' NOT NULL,
	"safai_fee_mode" text,
	"wheat_rate" numeric(12, 2) NOT NULL,
	"fee_kg_from_wallet" numeric(12, 3) DEFAULT '0' NOT NULL,
	"status" "entry_status" DEFAULT 'active' NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "deposits_receipt_unique" UNIQUE("shop_id","receipt_no"),
	CONSTRAINT "deposits_gross_positive" CHECK ("deposits"."gross_kg" > 0),
	CONSTRAINT "deposits_kachra_not_negative" CHECK ("deposits"."kachra_kg" >= 0),
	CONSTRAINT "deposits_net_positive" CHECK ("deposits"."net_kg" > 0),
	CONSTRAINT "deposits_net_matches" CHECK ("deposits"."net_kg" = "deposits"."gross_kg" - "deposits"."kachra_kg"),
	CONSTRAINT "deposits_saaf_no_kachra" CHECK ("deposits"."grade" <> 'saaf' OR "deposits"."kachra_kg" = 0),
	CONSTRAINT "deposits_fee_mode" CHECK ("deposits"."safai_fee_mode" IN ('cash','wallet'))
);
--> statement-breakpoint
CREATE TABLE "issues" (
	"id" serial PRIMARY KEY NOT NULL,
	"shop_id" integer DEFAULT 1 NOT NULL,
	"receipt_no" text NOT NULL,
	"customer_id" integer NOT NULL,
	"atta_kg" numeric(12, 3) NOT NULL,
	"atta_rate" numeric(12, 2) NOT NULL,
	"wheat_rate" numeric(12, 2) NOT NULL,
	"bill_total" numeric(12, 2) NOT NULL,
	"wheat_used_kg" numeric(12, 3) NOT NULL,
	"cash_paid" numeric(12, 2) DEFAULT '0' NOT NULL,
	"status" "entry_status" DEFAULT 'active' NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "issues_receipt_unique" UNIQUE("shop_id","receipt_no"),
	CONSTRAINT "issues_atta_positive" CHECK ("issues"."atta_kg" > 0)
);
--> statement-breakpoint
CREATE TABLE "ledger_entries" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"shop_id" integer DEFAULT 1 NOT NULL,
	"customer_id" integer NOT NULL,
	"type" text NOT NULL,
	"wheat_kg_delta" numeric(12, 3) NOT NULL,
	"ref_table" text NOT NULL,
	"ref_id" integer NOT NULL,
	"voids_entry_id" bigint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ledger_type" CHECK ("ledger_entries"."type" IN ('deposit','safai_fee_wallet','issue','withdrawal','void'))
);
--> statement-breakpoint
CREATE TABLE "pisai_jobs" (
	"id" serial PRIMARY KEY NOT NULL,
	"shop_id" integer DEFAULT 1 NOT NULL,
	"receipt_no" text NOT NULL,
	"customer_id" integer,
	"customer_label" text,
	"gross_kg" numeric(12, 3) NOT NULL,
	"grade" "grade" NOT NULL,
	"kachra_kg" numeric(12, 3) DEFAULT '0' NOT NULL,
	"net_kg" numeric(12, 3) NOT NULL,
	"atta_out_kg" numeric(12, 3),
	"rate" numeric(12, 2) NOT NULL,
	"fee" numeric(12, 2) NOT NULL,
	"status" "entry_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pisai_receipt_unique" UNIQUE("shop_id","receipt_no"),
	CONSTRAINT "pisai_gross_positive" CHECK ("pisai_jobs"."gross_kg" > 0),
	CONSTRAINT "pisai_net_matches" CHECK ("pisai_jobs"."net_kg" = "pisai_jobs"."gross_kg" - "pisai_jobs"."kachra_kg")
);
--> statement-breakpoint
CREATE TABLE "rates" (
	"id" serial PRIMARY KEY NOT NULL,
	"shop_id" integer DEFAULT 1 NOT NULL,
	"kind" "rate_kind" NOT NULL,
	"rate" numeric(12, 2) NOT NULL,
	"effective_from" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rates_kind_date_unique" UNIQUE("shop_id","kind","effective_from"),
	CONSTRAINT "rates_rate_not_negative" CHECK ("rates"."rate" >= 0)
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"shop_id" integer DEFAULT 1 NOT NULL,
	"key" text NOT NULL,
	"value" jsonb NOT NULL,
	CONSTRAINT "settings_shop_id_key_pk" PRIMARY KEY("shop_id","key")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"shop_id" integer DEFAULT 1 NOT NULL,
	"username" text NOT NULL,
	"password_hash" text NOT NULL,
	"pin_hash" text,
	CONSTRAINT "users_username_unique" UNIQUE("username")
);
--> statement-breakpoint
CREATE TABLE "withdrawals" (
	"id" serial PRIMARY KEY NOT NULL,
	"shop_id" integer DEFAULT 1 NOT NULL,
	"receipt_no" text NOT NULL,
	"customer_id" integer NOT NULL,
	"kg" numeric(12, 3) NOT NULL,
	"status" "entry_status" DEFAULT 'active' NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "withdrawals_receipt_unique" UNIQUE("shop_id","receipt_no"),
	CONSTRAINT "withdrawals_kg_positive" CHECK ("withdrawals"."kg" > 0)
);
--> statement-breakpoint
ALTER TABLE "deposits" ADD CONSTRAINT "deposits_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issues" ADD CONSTRAINT "issues_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_voids_entry_id_ledger_entries_id_fk" FOREIGN KEY ("voids_entry_id") REFERENCES "public"."ledger_entries"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pisai_jobs" ADD CONSTRAINT "pisai_jobs_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "withdrawals" ADD CONSTRAINT "withdrawals_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cash_date_idx" ON "cash_entries" USING btree ("entry_date");--> statement-breakpoint
CREATE INDEX "customers_name_idx" ON "customers" USING btree ("name");--> statement-breakpoint
CREATE INDEX "customers_phone_idx" ON "customers" USING btree ("phone");--> statement-breakpoint
CREATE INDEX "deposits_customer_idx" ON "deposits" USING btree ("customer_id","created_at");--> statement-breakpoint
CREATE INDEX "issues_customer_idx" ON "issues" USING btree ("customer_id","created_at");--> statement-breakpoint
CREATE INDEX "ledger_customer_idx" ON "ledger_entries" USING btree ("customer_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "ledger_void_once" ON "ledger_entries" USING btree ("voids_entry_id");--> statement-breakpoint
CREATE INDEX "withdrawals_customer_idx" ON "withdrawals" USING btree ("customer_id","created_at");