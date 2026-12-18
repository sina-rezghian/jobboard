from django.core.management.base import BaseCommand

from api.sandbox import cleanup_expired_sandboxes


class Command(BaseCommand):
    help = "Remove expired demo sandboxes and all their synthetic records."

    def handle(self, *args, **options):
        total = 0
        while deleted := cleanup_expired_sandboxes(limit=25):
            total += deleted
        self.stdout.write(self.style.SUCCESS(f"Removed {total} expired demo sandboxes."))
