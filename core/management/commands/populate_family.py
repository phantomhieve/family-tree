from django.core.management.base import BaseCommand
from core.models import FamilyMember
import random
from datetime import date, timedelta

class Command(BaseCommand):
    help = 'Populates the database with a realistic Khetan family tree'

    def handle(self, *args, **kwargs):
        self.stdout.write('Wiping existing family data...')
        FamilyMember.objects.all().delete()

        self.stdout.write('Generating family tree...')
        
        # Male names (Indian/Marwari context)
        MALE_NAMES = [
            'Ram', 'Shyam', 'Gopal', 'Krishna', 'Mohan', 'Suresh', 'Ramesh', 'Mahesh', 
            'Dinesh', 'Mukesh', 'Rajesh', 'Sanjay', 'Ajay', 'Vijay', 'Rahul', 'Rohit', 
            'Amit', 'Sumit', 'Vikas', 'Vishal', 'Anil', 'Sunil', 'Kishore', 'Narendra'
        ]
        
        # Female names for children
        DAUGHTER_NAMES = [
            'Sita', 'Radha', 'Gita', 'Laxmi', 'Saraswati', 'Durga', 'Sunita', 'Anita', 
            'Kavita', 'Savita', 'Rekha', 'Meena', 'Seema', 'Priya', 'Neha', 'Sneha', 
            'Pooja', 'Anjali', 'Aarti', 'Kiran', 'Suman', 'Rani', 'Shashi'
        ]
        
        # Wife names
        WIFE_NAMES = [
            'Kamla', 'Vimla', 'Sarla', 'Pushpa', 'Usha', 'Asha', 'Nisha', 'Renu', 
            'Manju', 'Anju', 'Rita', 'Gauri', 'Parvati', 'Indu', 'Chanda'
        ]

        LAST_NAME = "Khetan"

        def random_date(start_year, end_year):
            start = date(start_year, 1, 1)
            end = date(end_year, 12, 31)
            return start + timedelta(days=random.randint(0, (end - start).days))

        # Generation 1 (The Patriarch)
        root_father = FamilyMember.objects.create(
            first_name="Girdhari Lal",
            last_name=LAST_NAME,
            spouse_name=f"{WIFE_NAMES[0]} Devi", 
            gender='M',
            birth_date=date(1940, 5, 15)
        )
        
        # Generation 2
        for i in range(3): # 3 Sons
            son = FamilyMember.objects.create(
                first_name=MALE_NAMES[i],
                last_name=LAST_NAME,
                spouse_name=f"{WIFE_NAMES[i+1]} Devi",
                gender='M',
                birth_date=random_date(1965 + (i*2), 1970 + (i*2)),
                father=root_father
            )
            
            # Additional Daughter for Gen 2 (Leaf node)
            if i == 0:
                FamilyMember.objects.create(
                    first_name=DAUGHTER_NAMES[0],
                    last_name=LAST_NAME,
                    gender='F', # Female -> No spouse name set usually (or husband name if we wanted, but logic stops expansion)
                    birth_date=random_date(1975, 1980),
                    father=root_father
                )
            
            # Generation 3 (Children of Sons)
            num_kids = random.randint(2, 3)
            for j in range(num_kids):
                is_son = random.choice([True, True, False]) # Mostly sons
                
                child_name = MALE_NAMES[i*3 + j + 5] if is_son else DAUGHTER_NAMES[i*3 + j + 5]
                spouse_val = f"{WIFE_NAMES[ (i*3 + j + 5) % len(WIFE_NAMES) ]} Devi" if (is_son and random.choice([True, False])) else None
                
                grandchild = FamilyMember.objects.create(
                    first_name=child_name,
                    last_name=LAST_NAME,
                    gender='M' if is_son else 'F',
                    spouse_name=spouse_val, # Only sons get spouses in this generation logic
                    birth_date=random_date(1990 + (j*2), 1998 + (j*2)),
                    father=son
                )
                
                # Generation 4 (Great-grandchildren from sons only)
                if is_son and spouse_val:
                    FamilyMember.objects.create(
                        first_name=MALE_NAMES[random.randint(0, len(MALE_NAMES)-1)],
                        last_name=LAST_NAME,
                        gender='M',
                        birth_date=date(2020, 1, 1),
                        father=grandchild
                    )
                    
                    FamilyMember.objects.create(
                        first_name=DAUGHTER_NAMES[random.randint(0, len(DAUGHTER_NAMES)-1)],
                        last_name=LAST_NAME,
                        gender='F',
                        birth_date=date(2022, 5, 5),
                        father=grandchild
                    )

        self.stdout.write(self.style.SUCCESS('Successfully populated family tree'))
