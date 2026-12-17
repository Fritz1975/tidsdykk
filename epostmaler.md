# E-postmaler for Tidsdykk (Supabase → Authentication → Emails)

## Magisk lenke eller engangskode
Emne: Logg inn på Tidsdykk

```html
<h2>Logg inn på Tidsdykk</h2>
<p>Trykk på knappen for å logge inn. Lenken virker én gang og går ut om en time.</p>
<p><a href="{{ .ConfirmationURL }}" style="display:inline-block;padding:12px 20px;background:#e8608f;color:#fff;border-radius:10px;text-decoration:none;font-weight:bold">Logg inn og grav videre</a></p>
<p style="color:#777;font-size:13px">Ba du ikke om dette? Da kan du se bort fra e-posten.</p>
```

## Endre e-postadresse (brukes når en gjest lagrer progresjonen som ny konto)
Emne: Bekreft e-posten din for Tidsdykk

```html
<h2>Lagre progresjonen din i Tidsdykk</h2>
<p>Trykk på knappen for å bekrefte {{ .NewEmail }}. Da blir streak, funn og tidligere runder lagret på kontoen din.</p>
<p><a href="{{ .ConfirmationURL }}" style="display:inline-block;padding:12px 20px;background:#e8608f;color:#fff;border-radius:10px;text-decoration:none;font-weight:bold">Bekreft og lagre</a></p>
<p style="color:#777;font-size:13px">Ba du ikke om dette? Da kan du se bort fra e-posten.</p>
```

## SMTP-innstillinger (Gmail)
- Avsenderadresse: den nye Gmail-adressen for spillet
- Avsendernavn: Tidsdykk
- Vert: smtp.gmail.com
- Port: 465
- Brukernavn: den nye Gmail-adressen
- Passord: app-passordet (16 tegn) – fylles inn av deg, aldri av Claude
- Minimumsintervall: 60 sekunder
- Etterpå: Authentication → Rate limits → «Rate limit for sending emails» til f.eks. 100 per time
