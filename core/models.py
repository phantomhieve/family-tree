from django.db import models


class FamilyMember(models.Model):
    GENDER_CHOICES = [
        ('M', 'Male'),
        ('F', 'Female'),
        ('O', 'Other'),
    ]

    first_name = models.CharField(max_length=100)
    last_name = models.CharField(max_length=100)
    spouse_name = models.CharField(max_length=100, blank=True, null=True)
    birth_date = models.DateField(null=True, blank=True)
    death_date = models.DateField(null=True, blank=True)
    gender = models.CharField(max_length=1, choices=GENDER_CHOICES, blank=True)
    photo = models.ImageField(upload_to='members_photos/', null=True, blank=True)
    bio = models.TextField(blank=True)

    # Relationships
    father = models.ForeignKey('self', on_delete=models.SET_NULL, null=True, blank=True, related_name='children')

    def __str__(self):
        return f"{self.first_name} {self.last_name}"


class MediaFile(models.Model):
    """Stores uploaded user media in PostgreSQL so app replicas stay 100% stateless & HA."""

    name = models.CharField(max_length=255, unique=True, db_index=True)
    content_type = models.CharField(max_length=128, default='application/octet-stream')
    data = models.BinaryField()
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name
