import mimetypes
from pathlib import Path
from django.core.management.base import BaseCommand
from core.models import MediaFile


class Command(BaseCommand):
    help = "Idempotently import files from a local directory into PostgreSQL MediaFile storage."

    def add_arguments(self, parser):
        parser.add_argument('source_dir', type=str, help='Root media directory to import')

    def handle(self, *args, **options):
        root = Path(options['source_dir']).resolve()
        if not root.is_dir():
            self.stderr.write(f"Directory not found: {root}")
            return
        count = 0
        for p in sorted(root.rglob('*')):
            if not p.is_file():
                continue
            rel = p.relative_to(root).as_posix()
            ctype = mimetypes.guess_type(rel)[0] or 'application/octet-stream'
            MediaFile.objects.update_or_create(
                name=rel,
                defaults={'content_type': ctype, 'data': p.read_bytes()},
            )
            count += 1
            self.stdout.write(f"Imported {rel} ({p.stat().st_size} bytes, {ctype})")
        self.stdout.write(self.style.SUCCESS(f"Imported {count} media file(s)."))
