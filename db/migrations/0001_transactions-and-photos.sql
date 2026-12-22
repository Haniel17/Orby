CREATE TABLE "orby_photo" (
	"userId" text NOT NULL,
	"id" text NOT NULL,
	"data" text NOT NULL,
	CONSTRAINT "orby_photo_pkey" PRIMARY KEY("userId","id")
);
--> statement-breakpoint
CREATE TABLE "orby_txn" (
	"userId" text NOT NULL,
	"n" integer NOT NULL,
	"txn" jsonb NOT NULL,
	CONSTRAINT "orby_txn_pkey" PRIMARY KEY("userId","n")
);
--> statement-breakpoint
ALTER TABLE "orby_state" ADD COLUMN "saveId" text;--> statement-breakpoint
ALTER TABLE "orby_photo" ADD CONSTRAINT "orby_photo_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orby_txn" ADD CONSTRAINT "orby_txn_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;