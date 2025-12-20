import json
from django.shortcuts import render, get_object_or_404
from django.http import JsonResponse
from django.contrib.auth.decorators import login_required
from django.views.decorators.http import require_http_methods
from django.views.decorators.csrf import ensure_csrf_cookie
from .models import FamilyMember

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
        data = json.loads(request.body)
        member = FamilyMember(
            first_name=data.get('first_name'),
            last_name=data.get('last_name'),
            spouse_name=data.get('spouse_name'),
            birth_date=data.get('birth_date') or None,
            death_date=data.get('death_date') or None,
            gender=data.get('gender') or '',
            father_id=data.get('father'),
        )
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
        data = json.loads(request.body)
        member.first_name = data.get('first_name', member.first_name)
        member.last_name = data.get('last_name', member.last_name)
        member.spouse_name = data.get('spouse_name', member.spouse_name)
        member.birth_date = data.get('birth_date') or None
        member.death_date = data.get('death_date') or None
        member.gender = data.get('gender', member.gender)
        
        if 'father' in data:
            member.father_id = data.get('father') or None
            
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
