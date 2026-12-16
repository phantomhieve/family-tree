from django.contrib import admin
from django.urls import path, re_path, include
from core import views as core_views

urlpatterns = [
    path('healthz', core_views.healthz, name='healthz'),
    re_path(r'^media/(?P<path>.+)$', core_views.serve_media, name='serve_media'),
    path('admin/', admin.site.urls),
    path('user/', include('django.contrib.auth.urls')),
    path('', include('core.urls')),
]
