import mimetypes
import posixpath
from django.conf import settings
from django.core.files.base import ContentFile
from django.core.files.storage import Storage
from django.utils.deconstruct import deconstructible


@deconstructible
class DatabaseMediaStorage(Storage):
    """Stateless PostgreSQL-backed Django media storage for multi-replica HA deployments."""

    def _normalize(self, name):
        clean = posixpath.normpath(str(name).replace('\\', '/')).lstrip('/')
        if clean.startswith('..'):
            raise ValueError(f"Invalid media path: {name}")
        return clean

    def _open(self, name, mode='rb'):
        from .models import MediaFile

        clean = self._normalize(name)
        obj = MediaFile.objects.get(name=clean)
        return ContentFile(bytes(obj.data), name=clean)

    def _save(self, name, content):
        from .models import MediaFile

        clean = self._normalize(name)
        content.seek(0)
        raw = content.read()
        ctype = getattr(content, 'content_type', None) or mimetypes.guess_type(clean)[0] or 'application/octet-stream'
        MediaFile.objects.update_or_create(
            name=clean,
            defaults={'content_type': ctype, 'data': raw},
        )
        return clean

    def exists(self, name):
        from .models import MediaFile

        return MediaFile.objects.filter(name=self._normalize(name)).exists()

    def delete(self, name):
        from .models import MediaFile

        MediaFile.objects.filter(name=self._normalize(name)).delete()

    def size(self, name):
        from .models import MediaFile

        obj = MediaFile.objects.only('data').get(name=self._normalize(name))
        return len(obj.data)

    def url(self, name):
        base = settings.MEDIA_URL.rstrip('/')
        return f"{base}/{self._normalize(name)}"
