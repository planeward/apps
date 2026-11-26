CREATE TABLE "channel_settings" (
	"installation_id" text NOT NULL,
	"channel_id" text NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"updated_by" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "channel_settings_installation_id_channel_id_pk" PRIMARY KEY("installation_id","channel_id")
);
