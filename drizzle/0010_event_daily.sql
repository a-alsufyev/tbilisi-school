CREATE TABLE "event_daily" (
	"day" date NOT NULL,
	"event" text NOT NULL,
	"target" text NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "event_daily_day_event_target_pk" PRIMARY KEY("day","event","target")
);
