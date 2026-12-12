CREATE TABLE "app_settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app_settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "gold_holdings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"form" text NOT NULL,
	"brand" text,
	"location" text,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "gold_holdings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "gold_prices" (
	"holding_id" uuid NOT NULL,
	"date" date NOT NULL,
	"price_per_gram" numeric(20,2) NOT NULL,
	CONSTRAINT "gold_prices_holding_id_date_pk" PRIMARY KEY("holding_id","date")
);
--> statement-breakpoint
ALTER TABLE "gold_prices" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "gold_trades" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"holding_id" uuid NOT NULL,
	"date" date NOT NULL,
	"type" text NOT NULL,
	"grams" numeric(18,4) NOT NULL,
	"amount" numeric(20,2) NOT NULL,
	"fee" numeric(20,2) DEFAULT 0 NOT NULL,
	"note" text,
	"transaction_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gold_trades_transaction_id_unique" UNIQUE("transaction_id"),
	CONSTRAINT "gold_trades_positive" CHECK ("gold_trades"."grams" > 0 and "gold_trades"."amount" >= 0 and "gold_trades"."fee" >= 0)
);
--> statement-breakpoint
ALTER TABLE "gold_trades" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "transaction_splits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"transaction_id" uuid NOT NULL,
	"category_id" uuid NOT NULL,
	"amount" numeric(20,2) NOT NULL,
	CONSTRAINT "transaction_splits_nonzero" CHECK ("transaction_splits"."amount" <> 0)
);
--> statement-breakpoint
ALTER TABLE "transaction_splits" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "gold_prices" ADD CONSTRAINT "gold_prices_holding_id_gold_holdings_id_fk" FOREIGN KEY ("holding_id") REFERENCES "public"."gold_holdings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gold_trades" ADD CONSTRAINT "gold_trades_holding_id_gold_holdings_id_fk" FOREIGN KEY ("holding_id") REFERENCES "public"."gold_holdings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gold_trades" ADD CONSTRAINT "gold_trades_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transaction_splits" ADD CONSTRAINT "transaction_splits_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transaction_splits" ADD CONSTRAINT "transaction_splits_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "gold_trades_holding_date" ON "gold_trades" USING btree ("holding_id","date");--> statement-breakpoint
CREATE INDEX "transaction_splits_transaction" ON "transaction_splits" USING btree ("transaction_id");