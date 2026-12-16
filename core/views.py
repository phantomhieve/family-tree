import json
import re
from django.shortcuts import render, get_object_or_404
from django.http import Http404, HttpResponse, JsonResponse
from django.contrib.auth.decorators import login_required
from django.views.decorators.http import require_http_methods
from django.views.decorators.csrf import ensure_csrf_cookie
from .models import FamilyMember, MediaFile

ALLOWED_PHOTO_EXTENSIONS = {'jpg', 'jpeg', 'png', 'webp', 'gif'}


def _sanitize_photo_filename(member_id, first_name, original_name):
    ext = original_name.rsplit('.', 1)[-1].lower() if '.' in original_name else ''
    if ext not in ALLOWED_PHOTO_EXTENSIONS:
        raise ValueError('Invalid image format. Allowed: JPG, PNG, WEBP, GIF.')
    safe_name = re.sub(r'[^A-Za-z0-9_-]', '_', str(first_name or 'member'))[:40]
    return f"member_{member_id}_{safe_name}.{ext}"

def healthz(request):
    return HttpResponse('ok', content_type='text/plain')


def serve_media(request, path):
    clean = path.lstrip('/')
    try:
        obj = MediaFile.objects.get(name=clean)
    except MediaFile.DoesNotExist:
        raise Http404("Media not found")
    resp = HttpResponse(bytes(obj.data), content_type=obj.content_type)
    resp['Cache-Control'] = 'public, max-age=604800'
    resp['Content-Security-Policy'] = "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox"
    resp['X-Content-Type-Options'] = 'nosniff'
    return resp


@ensure_csrf_cookie
def index(request):
    return render(request, 'core/index.html')

def serialize_member(member):
    return {
        'id': member.id,
        'first_name': member.first_name,
        'last_name': member.last_name,
        'spouse_name': member.spouse_name,
        'birth_date': member.birth_date.isoformat() if member.birth_date else None,
        'death_date': member.death_date.isoformat() if member.death_date else None,
        'gender': member.gender,
        'father_id': member.father_id,
        'photo_url': member.photo.url if member.photo else None,
    }

def get_members(request):
    members = FamilyMember.objects.all()
    data = [serialize_member(m) for m in members]
    return JsonResponse({'members': data})

@login_required
@require_http_methods(["POST"])
def add_member(request):
    try:
        # Check content type to decide between JSON and Form Data
        if request.content_type == 'application/json':
            data = json.loads(request.body)
        else:
            data = request.POST

        member = FamilyMember(
            first_name=data.get('first_name'),
            last_name=data.get('last_name'),
            spouse_name=data.get('spouse_name'),
            birth_date=data.get('birth_date') or None,
            death_date=data.get('death_date') or None,
            gender=data.get('gender') or '',
            father_id=data.get('father'),
        )
        
        if 'photo' in request.FILES:
            photo = request.FILES['photo']
            if photo.size > 4 * 1024 * 1024:
                return JsonResponse({'status': 'error', 'message': 'Image too large. Max 4MB.'}, status=400)
            
            filename = _sanitize_photo_filename(0, data.get('first_name'), photo.name)
            # Save first to get ID
            member.save()
            
            # Rename and Save Photo
            filename = _sanitize_photo_filename(member.id, member.first_name, photo.name)
            member.photo.save(filename, photo, save=True)
        else:
            member.save()

        member.refresh_from_db()
        return JsonResponse({'status': 'success', 'member': serialize_member(member)})
    except Exception as e:
        return JsonResponse({'status': 'error', 'message': str(e)}, status=400)

@login_required
@require_http_methods(["POST", "PUT"])
def edit_member(request, member_id):
    member = get_object_or_404(FamilyMember, id=member_id)
    try:
        if request.content_type == 'application/json':
            data = json.loads(request.body)
        else:
            data = request.POST
            if request.method == 'POST':
                 data = request.POST

        member.first_name = data.get('first_name', member.first_name)
        member.last_name = data.get('last_name', member.last_name)
        member.spouse_name = data.get('spouse_name', member.spouse_name)
        member.birth_date = data.get('birth_date') or None
        member.death_date = data.get('death_date') or None
        member.gender = data.get('gender', member.gender)
        
        if 'father' in data:
            member.father_id = data.get('father') or None
            
        if 'photo' in request.FILES:
            photo = request.FILES['photo']
            if photo.size > 4 * 1024 * 1024:
                return JsonResponse({'status': 'error', 'message': 'Image too large. Max 4MB.'}, status=400)

            filename = _sanitize_photo_filename(member.id, member.first_name, photo.name)

            # Delete old photo if it exists
            if member.photo:
                member.photo.delete(save=False)

            # Rename and Save New Photo
            member.photo.save(filename, photo, save=False)
            
        member.save()
        member.refresh_from_db()
        return JsonResponse({'status': 'success', 'member': serialize_member(member)})
    except Exception as e:
        return JsonResponse({'status': 'error', 'message': str(e)}, status=400)

@login_required
@require_http_methods(["POST", "DELETE"])
def delete_member(request, member_id):
    member = get_object_or_404(FamilyMember, id=member_id)
    member.delete()
    return JsonResponse({'status': 'success'})
