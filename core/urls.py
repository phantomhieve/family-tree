from django.urls import path
from . import views

urlpatterns = [
    path('', views.index, name='index'),
    path('api/members/', views.get_members, name='get_members'),
    path('api/members/add/', views.add_member, name='add_member'),
    path('api/members/<int:member_id>/edit/', views.edit_member, name='edit_member'),
    path('api/members/<int:member_id>/delete/', views.delete_member, name='delete_member'),
]
