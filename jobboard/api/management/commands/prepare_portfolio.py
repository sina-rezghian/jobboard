from django.conf import settings
from django.core.management import BaseCommand, CommandError, call_command
from django.db import connection, transaction


# Serializes writes against the same portfolio database across Vercel builds.
PORTFOLIO_MIGRATION_LOCK = 269478111


class Command(BaseCommand):
    help = "Apply portfolio migrations and prepare the shared throttling cache."

    def handle(self, *args, **options):
        if not settings.DEMO_MODE or settings.DEBUG:
            raise CommandError("Portfolio preparation requires DEMO_MODE=1 and DJANGO_DEBUG=0.")

        with transaction.atomic():
            with connection.cursor() as cursor:
                cursor.execute("SELECT pg_advisory_xact_lock(%s)", [PORTFOLIO_MIGRATION_LOCK])
            call_command("migrate", interactive=False)
            call_command("createcachetable")
