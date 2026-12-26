<#
  SmartCampus - tests d'API de bout en bout (S8-C1, S8-C2, S8-C3)

  Prerequis : docker compose up -d  (API sur http://localhost:8082, base dans le conteneur smartcampus-db)
  Lancer depuis la racine du projet :
      powershell -ExecutionPolicy Bypass -File .\scripts\tests-api.ps1
  Options :
      -SansRappel   saute le test du rappel (il dure environ 3 minutes)

  Le script :
    - choisit un jour lointain au hasard pour ne pas gener les vraies reservations ;
    - annule tout ce qu'il a cree a la fin (le stock revient a l'etat initial) ;
    - ecrit le resultat dans rapport-tests-api.csv (preuve a joindre aux tickets Jira) ;
    - ne contient que de l'ASCII (pas d'accents) pour fonctionner sur PowerShell 5.1.

  Les mots de passe par defaut sont ceux de DataSeeder : adapte-les avec les parametres si besoin.
#>
param(
    [string]$Base = 'http://localhost:8082',
    [string]$ConteneurDb = 'smartcampus-db',
    [string]$MdpAdmin = 'admin@1234',
    [string]$MdpEnseignant = 'Prof@1234',
    [string]$MdpEtudiant = 'etudiant123',
    [string]$MdpSuperviseur = 'Super@1234',
    [switch]$SansRappel
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Net.Http
[System.Net.ServicePointManager]::DefaultConnectionLimit = 64
$client = New-Object System.Net.Http.HttpClient
$client.Timeout = [TimeSpan]::FromSeconds(60)
$inv = [System.Globalization.CultureInfo]::InvariantCulture

$script:ok = 0
$script:ko = 0
$script:ignores = 0
$script:resultats = New-Object System.Collections.ArrayList
$script:crees = New-Object System.Collections.ArrayList

# ------------------------------------------------------------------ outils

function NewRequest([string]$Method, [string]$Path, $Body, [string]$Token) {
    $verbe = New-Object System.Net.Http.HttpMethod -ArgumentList $Method
    $req = New-Object System.Net.Http.HttpRequestMessage -ArgumentList @($verbe, "$Base$Path")
    if ($Token) {
        $req.Headers.Authorization = New-Object System.Net.Http.Headers.AuthenticationHeaderValue -ArgumentList @('Bearer', $Token)
    }
    if ($null -ne $Body) {
        $json = $Body | ConvertTo-Json -Depth 6 -Compress
        $req.Content = New-Object System.Net.Http.StringContent -ArgumentList @($json, [System.Text.Encoding]::UTF8, 'application/json')
    }
    return $req
}

function Call([string]$Method, [string]$Path, $Body = $null, [string]$Token = '') {
    $res = $client.SendAsync((NewRequest $Method $Path $Body $Token)).GetAwaiter().GetResult()
    $text = $res.Content.ReadAsStringAsync().GetAwaiter().GetResult()
    $json = $null
    if ($text) { try { $json = $text | ConvertFrom-Json } catch { $json = $null } }
    return [pscustomobject]@{ Status = [int]$res.StatusCode; Body = $json; Text = $text }
}

function Login([string]$Email, [string]$Mdp) {
    $r = Call 'POST' '/api/auth/login' @{ email = $Email; password = $Mdp }
    if ($r.Status -ne 200) { throw "Connexion impossible pour $Email (HTTP $($r.Status)). Adapte le mot de passe avec les parametres du script." }
    return $r.Body.token
}

function Sql([string]$Requete) {
    $ancien = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try { return ((& docker exec $ConteneurDb psql -U smartcampus -d smartcampus -t -A -c $Requete 2>&1 | Out-String).Trim()) }
    finally { $ErrorActionPreference = $ancien }
}

function Slot([datetime]$Jour, [int]$H, [int]$M = 0) {
    return $Jour.AddHours($H).AddMinutes($M).ToString("yyyy-MM-dd'T'HH:mm:ss", $inv)
}

function Check([string]$Nom, [bool]$Condition, [string]$Detail = '') {
    if ($Condition) {
        $script:ok++
        Write-Host "[ OK ] $Nom" -ForegroundColor Green
        $statut = 'OK'
    } else {
        $script:ko++
        Write-Host "[FAIL] $Nom  $Detail" -ForegroundColor Red
        $statut = 'ECHEC'
    }
    [void]$script:resultats.Add([pscustomobject]@{ Test = $Nom; Resultat = $statut; Detail = $Detail })
}

function Ignorer([string]$Nom, [string]$Raison) {
    $script:ignores++
    Write-Host "[SKIP] $Nom ($Raison)" -ForegroundColor Yellow
    [void]$script:resultats.Add([pscustomobject]@{ Test = $Nom; Resultat = 'IGNORE'; Detail = $Raison })
}

function Section([string]$Titre) {
    Write-Host ''
    Write-Host "=== $Titre ===" -ForegroundColor Cyan
}

function Attendre([scriptblock]$Condition, [int]$Secondes = 100) {
    $fin = (Get-Date).AddSeconds($Secondes)
    while ((Get-Date) -lt $fin) {
        if (& $Condition) { return $true }
        Start-Sleep -Seconds 5
    }
    return $false
}

# Cree une reservation et la memorise pour le nettoyage final
function Reserver($Token, $SalleId, [string]$Debut, [int]$Duree, $Motif = $null, $Materiels = $null) {
    $corps = @{ salleId = $SalleId; dateDebut = $Debut; dureeMinutes = $Duree }
    if ($Motif) { $corps.motif = $Motif }
    if ($Materiels) { $corps.materiels = @($Materiels) }
    $r = Call 'POST' '/api/reservations' $corps $Token
    if ($r.Status -eq 201 -and $r.Body) { [void]$script:crees.Add(@{ id = $r.Body.id; token = $Token }) }
    return $r
}

function Dispo($MaterielId, [string]$TokenSup) {
    $liste = @((Call 'GET' '/api/stock' $null $TokenSup).Body)
    return ($liste | Where-Object { $_.id -eq $MaterielId } | Select-Object -First 1).quantiteDisponible
}

function NbNotif([string]$Token, $ReservationId, [string]$Type) {
    $liste = @((Call 'GET' '/api/notifications' $null $Token).Body)
    return @($liste | Where-Object { $_.reservationId -eq $ReservationId -and $_.type -eq $Type }).Count
}

function Nettoyer {
    foreach ($c in $script:crees) {
        try { [void](Call 'DELETE' "/api/reservations/$($c.id)" $null $c.token) } catch { }
    }
    [void](Sql "DELETE FROM feedbacks WHERE commentaire LIKE '[TEST S8-C3]%';")
}

# ------------------------------------------------------------------ preparation

Write-Host "SmartCampus - tests d'API sur $Base" -ForegroundColor White

$tAdmin = Login 'admin@ensak.ma' $MdpAdmin
$tEns = Login 'enseignant@ensak.ma' $MdpEnseignant
$tEtu = Login 'etudiant@ensak.ma' $MdpEtudiant
$tSup = Login 'superviseur@ensak.ma' $MdpSuperviseur

$salles = @((Call 'GET' '/api/salles' $null $tEns).Body)
$salle = $salles | Where-Object { $_.type -eq 'SALLE' -and $_.etat -eq 'DISPONIBLE' } | Select-Object -First 1
$amphi = $salles | Where-Object { $_.type -eq 'AMPHITHEATRE' -and $_.etat -eq 'DISPONIBLE' } | Select-Object -First 1
$horsService = $salles | Where-Object { $_.etat -eq 'HORS_SERVICE' } | Select-Object -First 1
if (-not $salle -or -not $amphi) { throw 'Il faut au moins une salle disponible et un amphitheatre disponible.' }

$jour = (Get-Date).Date.AddDays(30 + (Get-Random -Maximum 300))
Write-Host "Jour de test : $($jour.ToString('yyyy-MM-dd', $inv))   salle : $($salle.nom)   amphi : $($amphi.nom)"

try {

# ================================================================== S8-C1
Section 'S8-C1 : reservations et conflits'

$r1 = Reserver $tEns $salle.id (Slot $jour 10) 60
Check 'C1.01 Reservation valide -> 201 et statut CONFIRMEE' ($r1.Status -eq 201 -and $r1.Body.statut -eq 'CONFIRMEE') "HTTP $($r1.Status) $($r1.Text)"
Check 'C1.02 L''heure de fin = debut + duree' ($r1.Status -eq 201 -and ([datetime]$r1.Body.dateFin - [datetime]$r1.Body.dateDebut).TotalMinutes -eq 60)

$r2 = Reserver $tEtu $salle.id (Slot $jour 10 30) 60
Check 'C1.03 Chevauchement (10h30-11h30 sur 10h-11h) -> 409 Creneau deja reserve' ($r2.Status -eq 409 -and $r2.Text -match 'Cr.neau d.j. r.serv') "HTTP $($r2.Status) $($r2.Text)"

$r3 = Reserver $tEtu $salle.id (Slot $jour 10) 60
Check 'C1.04 Meme creneau exact -> 409' ($r3.Status -eq 409) "HTTP $($r3.Status)"

$r4 = Reserver $tEtu $salle.id (Slot $jour 11) 60
Check 'C1.05 Creneau qui commence a la fin de l''autre (11h-12h) -> 201' ($r4.Status -eq 201) "HTTP $($r4.Status) $($r4.Text)"

$r5 = Reserver $tEtu $salle.id (Slot $jour 9) 60
Check 'C1.06 Creneau qui finit au debut de l''autre (9h-10h) -> 201' ($r5.Status -eq 201) "HTTP $($r5.Status) $($r5.Text)"

if ($horsService) {
    $r6 = Reserver $tEns $horsService.id (Slot $jour 10) 60
    Check 'C1.07 Salle HORS_SERVICE -> 409' ($r6.Status -eq 409 -and $r6.Text -match 'hors service') "HTTP $($r6.Status) $($r6.Text)"
} else { Ignorer 'C1.07 Salle HORS_SERVICE' 'aucune salle hors service en base : mets-en une avec le formulaire Salles' }

$r7 = Reserver $tEns $salle.id ((Get-Date).AddHours(-3).ToString("yyyy-MM-dd'T'HH:mm:ss", $inv)) 60
Check 'C1.08 Debut dans le passe -> 400' ($r7.Status -eq 400) "HTTP $($r7.Status)"

$r8 = Reserver $tEns $salle.id (Slot $jour 7) 60
Check 'C1.09 Debut avant 08:00 -> 400' ($r8.Status -eq 400) "HTTP $($r8.Status)"

$r9 = Reserver $tEns $salle.id (Slot $jour 19 30) 60
Check 'C1.10 Fin apres 20:00 -> 400' ($r9.Status -eq 400) "HTTP $($r9.Status)"

$r10 = Reserver $tEns $salle.id (Slot $jour 16) 15
Check 'C1.11 Duree de 15 min (minimum 30) -> 400' ($r10.Status -eq 400) "HTTP $($r10.Status)"

$r11 = Call 'POST' '/api/reservations' @{ salleId = $salle.id; dureeMinutes = 60 } $tEns
Check 'C1.12 Champs obligatoires manquants -> 400' ($r11.Status -eq 400) "HTTP $($r11.Status)"

$r12 = Call 'POST' '/api/reservations' @{ salleId = $salle.id; dateDebut = (Slot $jour 16); dureeMinutes = 60 } $tSup
Check 'C1.13 Le superviseur ne peut pas reserver -> 403' ($r12.Status -eq 403) "HTTP $($r12.Status)"

$r13 = Call 'POST' '/api/reservations' @{ salleId = $salle.id; dateDebut = (Slot $jour 16); dureeMinutes = 60 }
Check 'C1.14 Sans jeton -> 401' ($r13.Status -eq 401) "HTTP $($r13.Status)"

# --- Amphitheatre
$a0 = Reserver $tEns $amphi.id (Slot $jour 14) 120
Check 'C1.15 Amphi sans motif -> 400' ($a0.Status -eq 400 -and $a0.Text -match 'motif') "HTTP $($a0.Status) $($a0.Text)"

$aA = Reserver $tEns $amphi.id (Slot $jour 14) 120 'Conference de test S8'
Check 'C1.16 Amphi avec motif -> 201 et statut EN_ATTENTE' ($aA.Status -eq 201 -and $aA.Body.statut -eq 'EN_ATTENTE') "HTTP $($aA.Status) $($aA.Text)"

$aB = Reserver $tEtu $amphi.id (Slot $jour 15) 60 'Atelier de test S8'
Check 'C1.17 Deux demandes en attente sur le meme creneau : la 2e n''est pas bloquee -> 201' ($aB.Status -eq 201 -and $aB.Body.statut -eq 'EN_ATTENTE') "HTTP $($aB.Status) $($aB.Text)"

$v0 = Call 'POST' "/api/reservations/$($aA.Body.id)/valider" $null $tEtu
Check 'C1.18 Un etudiant ne peut pas valider -> 403' ($v0.Status -eq 403) "HTTP $($v0.Status)"

$v1 = Call 'POST' "/api/reservations/$($aA.Body.id)/valider" $null $tAdmin
Check 'C1.19 L''admin valide la premiere demande -> CONFIRMEE' ($v1.Status -eq 200 -and $v1.Body.statut -eq 'CONFIRMEE') "HTTP $($v1.Status) $($v1.Text)"

$v2 = Call 'POST' "/api/reservations/$($aB.Body.id)/valider" $null $tAdmin
Check 'C1.20 Approbation de la 2e (chevauche la 1re confirmee) -> 409 Conflit' ($v2.Status -eq 409 -and $v2.Text -match 'Conflit') "HTTP $($v2.Status) $($v2.Text)"

$attente = @((Call 'GET' '/api/reservations/en-attente' $null $tAdmin).Body | ForEach-Object { $_.id })
Check 'C1.21 La demande en conflit reste EN_ATTENTE' ($attente -contains $aB.Body.id)

$rf = Call 'POST' "/api/reservations/$($aB.Body.id)/refuser" @{ motif = '' } $tAdmin
Check 'C1.22 Refus sans motif -> 400' ($rf.Status -eq 400) "HTTP $($rf.Status)"
$rf2 = Call 'POST' "/api/reservations/$($aB.Body.id)/refuser" @{ motif = 'Amphi deja pris' } $tAdmin
Check 'C1.23 Refus avec motif -> REFUSEE' ($rf2.Status -eq 200 -and $rf2.Body.statut -eq 'REFUSEE') "HTTP $($rf2.Status) $($rf2.Text)"

# --- Annulation
$c0 = Call 'DELETE' "/api/reservations/$($r1.Body.id)" $null $tEtu
Check 'C1.24 Annulation par un autre utilisateur -> 403' ($c0.Status -eq 403) "HTTP $($c0.Status)"

$c1 = Call 'DELETE' "/api/reservations/$($r1.Body.id)" $null $tEns
Check 'C1.25 Annulation avant le debut par le proprietaire -> ANNULEE' ($c1.Status -eq 200 -and $c1.Body.statut -eq 'ANNULEE') "HTTP $($c1.Status) $($c1.Text)"

$c2 = Call 'DELETE' "/api/reservations/$($r1.Body.id)" $null $tEns
Check 'C1.26 Annuler deux fois -> 409' ($c2.Status -eq 409) "HTTP $($c2.Status)"

$r14 = Reserver $tEtu $salle.id (Slot $jour 10) 60
Check 'C1.27 Apres annulation, le creneau est de nouveau libre -> 201' ($r14.Status -eq 201) "HTTP $($r14.Status) $($r14.Text)"

$p = Reserver $tEns $salle.id (Slot $jour 17) 60
Sql "UPDATE reservations SET date_debut = now() - interval '30 minutes', date_fin = now() + interval '30 minutes' WHERE id = $($p.Body.id);" | Out-Null
$c3 = Call 'DELETE' "/api/reservations/$($p.Body.id)" $null $tEns
Check 'C1.28 Annulation apres le debut -> 409 deja commence' ($c3.Status -eq 409 -and $c3.Text -match 'commenc') "HTTP $($c3.Status) $($c3.Text)"
Sql "UPDATE reservations SET statut = 'ANNULEE' WHERE id = $($p.Body.id);" | Out-Null

# ================================================================== S8-C2
Section 'S8-C2 : stock et reservations de materiel'

$j2 = $jour.AddDays(1)
$nomArt = 'Article test concurrence'
$stock = @((Call 'GET' '/api/stock' $null $tSup).Body)
$mat = $stock | Where-Object { $_.etat -ne 'DEFECTUEUX' -and $_.quantiteDisponible -ge 6 -and $_.designation -ne $nomArt } | Select-Object -First 1
$def = $stock | Where-Object { $_.etat -eq 'DEFECTUEUX' } | Select-Object -First 1

if (-not $mat) {
    Ignorer 'C2.xx Tests de materiel' 'aucun article en bon etat avec au moins 6 unites disponibles'
} else {
    $d0 = Dispo $mat.id $tSup
    Write-Host "Article de test : $($mat.designation) (disponible au depart : $d0)"

    $m1 = Reserver $tEns $salle.id (Slot $j2 8) 60 $null @(@{ materielId = $mat.id; quantite = 2 })
    Check 'C2.01 Quantite suffisante -> 201' ($m1.Status -eq 201) "HTTP $($m1.Status) $($m1.Text)"
    Check 'C2.02 Le stock disponible diminue de la quantite reservee' ((Dispo $mat.id $tSup) -eq ($d0 - 2)) "attendu $($d0 - 2), obtenu $(Dispo $mat.id $tSup)"

    $m2 = Reserver $tEns $salle.id (Slot $j2 10) 60 $null @(@{ materielId = $mat.id; quantite = $d0 + 999 })
    Check 'C2.03 Quantite insuffisante -> 409 Stock insuffisant' ($m2.Status -eq 409 -and $m2.Text -match 'Stock insuffisant') "HTTP $($m2.Status) $($m2.Text)"
    Check 'C2.04 Le stock n''a pas bouge apres le refus' ((Dispo $mat.id $tSup) -eq ($d0 - 2))

    $m3 = Reserver $tEns $salle.id (Slot $j2 12) 60 $null @(@{ materielId = $mat.id; quantite = -3 })
    Check 'C2.05 Quantite negative -> 400  (sinon ajoute @Min(1) sur LigneMaterielRequest.quantite)' ($m3.Status -eq 400) "HTTP $($m3.Status) $($m3.Text)"

    $m4 = Reserver $tEns $salle.id (Slot $j2 12) 60 $null @(@{ materielId = $mat.id; quantite = 0 })
    Check 'C2.06 Quantite nulle -> 400' ($m4.Status -eq 400) "HTTP $($m4.Status) $($m4.Text)"

    if ($def) {
        $m5 = Reserver $tEns $salle.id (Slot $j2 14) 60 $null @(@{ materielId = $def.id; quantite = 1 })
        Check 'C2.07 Article defectueux -> 409' ($m5.Status -eq 409) "HTTP $($m5.Status) $($m5.Text)"
    } else { Ignorer 'C2.07 Article defectueux' 'aucun article defectueux en base' }

    $m6 = Reserver $tEns $salle.id (Slot $j2 16) 60 $null @(@{ materielId = 99999999; quantite = 1 })
    Check 'C2.08 Article inconnu -> 404' ($m6.Status -eq 404) "HTTP $($m6.Status)"

    $x1 = Call 'DELETE' "/api/reservations/$($m1.Body.id)" $null $tEns
    Check 'C2.09 Annulation -> le stock est restitue' ($x1.Status -eq 200 -and (Dispo $mat.id $tSup) -eq $d0) "disponible = $(Dispo $mat.id $tSup), attendu $d0"
    $x2 = Call 'DELETE' "/api/reservations/$($m1.Body.id)" $null $tEns
    Check 'C2.10 Annuler deux fois : pas de double restitution' ($x2.Status -eq 409 -and (Dispo $mat.id $tSup) -eq $d0) "disponible = $(Dispo $mat.id $tSup), attendu $d0"

    # Amphi + materiel : regle du code actuel = controle a la demande, decrementation a la validation
    $j3 = $jour.AddDays(2)
    $am1 = Reserver $tEns $amphi.id (Slot $j3 9) 60 'Test materiel S8' @(@{ materielId = $mat.id; quantite = 1 })
    Check 'C2.11 Amphi + materiel : demande EN_ATTENTE' ($am1.Status -eq 201 -and $am1.Body.statut -eq 'EN_ATTENTE') "HTTP $($am1.Status) $($am1.Text)"
    Check 'C2.12 Demande en attente : le stock n''est pas encore decremente' ((Dispo $mat.id $tSup) -eq $d0) "disponible = $(Dispo $mat.id $tSup), attendu $d0"
    $av = Call 'POST' "/api/reservations/$($am1.Body.id)/valider" $null $tAdmin
    Check 'C2.13 Validation par l''admin -> le stock est decremente' ($av.Status -eq 200 -and (Dispo $mat.id $tSup) -eq ($d0 - 1)) "HTTP $($av.Status), disponible = $(Dispo $mat.id $tSup)"
    $ax = Call 'DELETE' "/api/reservations/$($am1.Body.id)" $null $tEns
    Check 'C2.14 Annulation de l''amphi confirme -> stock restitue' ($ax.Status -eq 200 -and (Dispo $mat.id $tSup) -eq $d0) "disponible = $(Dispo $mat.id $tSup)"

    $am2 = Reserver $tEns $amphi.id (Slot $j3 11) 60 'Test refus S8' @(@{ materielId = $mat.id; quantite = 1 })
    $ar = Call 'POST' "/api/reservations/$($am2.Body.id)/refuser" @{ motif = 'Test refus' } $tAdmin
    Check 'C2.15 Refus d''une demande avec materiel -> stock inchange' ($ar.Status -eq 200 -and (Dispo $mat.id $tSup) -eq $d0) "disponible = $(Dispo $mat.id $tSup)"

    # Concurrence : N demandes simultanees (une par salle) pour 3 unites
    $art = $stock | Where-Object { $_.designation -eq $nomArt } | Select-Object -First 1
    if (-not $art) {
        [void](Call 'POST' '/api/stock' @{ designation = $nomArt; quantiteTotale = 3; etat = 'BON' } $tSup)
        $art = @((Call 'GET' '/api/stock' $null $tSup).Body) | Where-Object { $_.designation -eq $nomArt } | Select-Object -First 1
    }
    $libres = @($salles | Where-Object { $_.type -eq 'SALLE' -and $_.etat -eq 'DISPONIBLE' })
    if ($art -and (Dispo $art.id $tSup) -eq 3 -and $libres.Count -ge 5) {
        $j4 = $jour.AddDays(3)
        $taches = New-Object System.Collections.ArrayList
        foreach ($s in $libres) {
            $corps = @{ salleId = $s.id; dateDebut = (Slot $j4 8); dureeMinutes = 60; materiels = @(@{ materielId = $art.id; quantite = 1 }) }
            [void]$taches.Add($client.SendAsync((NewRequest 'POST' '/api/reservations' $corps $tEns)))
        }
        [System.Threading.Tasks.Task]::WaitAll([System.Threading.Tasks.Task[]]$taches.ToArray())
        $codes = @()
        foreach ($t in $taches) {
            $codes += [int]$t.Result.StatusCode
            if ([int]$t.Result.StatusCode -eq 201) {
                $b = $t.Result.Content.ReadAsStringAsync().GetAwaiter().GetResult() | ConvertFrom-Json
                [void]$script:crees.Add(@{ id = $b.id; token = $tEns })
            }
        }
        $nb201 = @($codes | Where-Object { $_ -eq 201 }).Count
        $nb409 = @($codes | Where-Object { $_ -eq 409 }).Count
        $dApres = Dispo $art.id $tSup
        Check "C2.16 Concurrence : $($libres.Count) demandes simultanees pour 3 unites -> exactement 3 acceptees" ($nb201 -eq 3) "acceptees = $nb201, codes = $($codes -join ',')"
        Check 'C2.17 Concurrence : les autres sont refusees en 409' ($nb409 -eq ($libres.Count - 3)) "409 = $nb409"
        Check 'C2.18 Concurrence : le stock tombe a 0 et ne devient jamais negatif' ($dApres -eq 0) "disponible = $dApres"
    } else {
        Ignorer 'C2.16-18 Test de concurrence' "il faut l'article test a 3 unites disponibles et au moins 5 salles libres (salles = $($libres.Count))"
    }
}

# ================================================================== S8-C3
Section 'S8-C3 : feedback, notifications et support'

# --- Feedback
$f0 = Call 'POST' '/api/feedbacks' @{ note = 0; commentaire = '[TEST S8-C3] note 0' } $tEtu
Check 'C3.01 Note 0 -> 400' ($f0.Status -eq 400) "HTTP $($f0.Status)"
$f6 = Call 'POST' '/api/feedbacks' @{ note = 6; commentaire = '[TEST S8-C3] note 6' } $tEtu
Check 'C3.02 Note 6 -> 400' ($f6.Status -eq 400) "HTTP $($f6.Status)"
$fn = Call 'POST' '/api/feedbacks' @{ commentaire = '[TEST S8-C3] sans note' } $tEtu
Check 'C3.03 Note absente -> 400' ($fn.Status -eq 400) "HTTP $($fn.Status)"
$f1 = Call 'POST' '/api/feedbacks' @{ note = 1; commentaire = '[TEST S8-C3] note 1' } $tEtu
Check 'C3.04 Note 1 acceptee -> 201' ($f1.Status -eq 201) "HTTP $($f1.Status) $($f1.Text)"
$f5 = Call 'POST' '/api/feedbacks' @{ note = 5; commentaire = '[TEST S8-C3] note 5' } $tEns
Check 'C3.05 Note 5 acceptee, auteur = utilisateur connecte' ($f5.Status -eq 201 -and $f5.Body.auteurEmail -eq 'enseignant@ensak.ma') "HTTP $($f5.Status) $($f5.Text)"
$fs = Call 'POST' '/api/feedbacks' @{ note = 4; commentaire = '[TEST S8-C3] superviseur' } $tSup
Check 'C3.06 Le superviseur peut envoyer un feedback' ($fs.Status -eq 201) "HTTP $($fs.Status)"
$fa = Call 'POST' '/api/feedbacks' @{ note = 5; commentaire = '[TEST S8-C3] admin' } $tAdmin
Check 'C3.07 L''admin ne peut pas envoyer de feedback -> 403' ($fa.Status -eq 403) "HTTP $($fa.Status)"

$l1 = Call 'GET' '/api/feedbacks' $null $tAdmin
Check 'C3.08 L''admin consulte la liste -> 200' ($l1.Status -eq 200) "HTTP $($l1.Status)"
if ($l1.Status -eq 200) {
    $notes = @($l1.Body.items | ForEach-Object { $_.note })
    $moy = [math]::Round(($notes | Measure-Object -Average).Average, 1)
    Check 'C3.09 La moyenne affichee correspond aux notes de la liste' ($l1.Body.moyenne -eq $moy -and $l1.Body.total -eq $notes.Count) "affichee = $($l1.Body.moyenne), calculee = $moy"
    Check 'C3.10 La repartition totalise tous les avis' ((($l1.Body.repartition | Measure-Object -Sum).Sum) -eq $l1.Body.total)
}
Check 'C3.11 Un etudiant ne peut pas lister les feedbacks -> 403' ((Call 'GET' '/api/feedbacks' $null $tEtu).Status -eq 403)
Check 'C3.12 Sans jeton -> 401' ((Call 'GET' '/api/feedbacks').Status -eq 401)

# --- Notifications : confirmation, annulation, bon destinataire
$j5 = $jour.AddDays(4)
$n1 = Reserver $tEns $salle.id (Slot $j5 10) 60
Check 'C3.13 Reservation d''une salle (pour les notifications)' ($n1.Status -eq 201) "HTTP $($n1.Status) $($n1.Text)"
Check 'C3.14 Confirmation : le titulaire recoit une notification CONFIRMATION' ((NbNotif $tEns $n1.Body.id 'CONFIRMATION') -eq 1)
Check 'C3.15 Confirmation : un autre utilisateur ne la recoit pas' ((NbNotif $tEtu $n1.Body.id 'CONFIRMATION') -eq 0)
Check 'C3.16 Confirmation : l''admin ne la recoit pas' ((NbNotif $tAdmin $n1.Body.id 'CONFIRMATION') -eq 0)

[void](Call 'DELETE' "/api/reservations/$($n1.Body.id)" $null $tEns)
Check 'C3.17 Annulation : le titulaire recoit une notification ANNULATION' ((NbNotif $tEns $n1.Body.id 'ANNULATION') -eq 1)
Check 'C3.18 Annulation : un autre utilisateur ne la recoit pas' ((NbNotif $tEtu $n1.Body.id 'ANNULATION') -eq 0)

$n2 = Reserver $tEns $salle.id (Slot $j5 12) 60
$cAdmin = Call 'POST' "/api/reservations/$($n2.Body.id)/annuler-admin" @{ motif = 'Test S8 electricite' } $tAdmin
if ($cAdmin.Status -eq 200) {
    $liste = @((Call 'GET' '/api/notifications' $null $tEns).Body)
    $notif = $liste | Where-Object { $_.reservationId -eq $n2.Body.id -and $_.type -eq 'ANNULATION' } | Select-Object -First 1
    Check 'C3.19 Annulation par l''admin : le titulaire est prevenu avec le motif' ($notif -and $notif.message -match 'administration' -and $notif.message -match 'Test S8') "$($notif.message)"
} else { Ignorer 'C3.19 Annulation par l''admin' "POST /annuler-admin a repondu HTTP $($cAdmin.Status) : adapte le corps de la requete" }

$na = Reserver $tEns $amphi.id (Slot $j5 14) 60 'Demande test notification S8'
Check 'C3.20 Demande d''amphi : l''admin recoit DEMANDE_AMPHI' ((NbNotif $tAdmin $na.Body.id 'DEMANDE_AMPHI') -eq 1)
Check 'C3.21 Demande d''amphi : l''etudiant ne la recoit pas' ((NbNotif $tEtu $na.Body.id 'DEMANDE_AMPHI') -eq 0)
[void](Call 'POST' "/api/reservations/$($na.Body.id)/valider" $null $tAdmin)
Check 'C3.22 Validation de l''amphi : le demandeur recoit CONFIRMATION' ((NbNotif $tEns $na.Body.id 'CONFIRMATION') -eq 1)

# --- Non-duplication
$dup = Sql 'SELECT COUNT(*) FROM (SELECT 1 FROM notifications GROUP BY destinataire_id, reservation_id, type HAVING COUNT(*) > 1) t;'
Check 'C3.23 Aucun doublon (destinataire, reservation, type) en base' ($dup -eq '0') "doublons = $dup"
$idNotif = Sql "SELECT id FROM notifications WHERE reservation_id = $($na.Body.id) AND type = 'CONFIRMATION' LIMIT 1;"
if ($idNotif -match '^\d+$') {
    $essai = Sql "INSERT INTO notifications (type, sujet, message, date_creation, statut_envoi, lue, tentatives, destinataire_id, reservation_id) SELECT type, sujet, message, date_creation, statut_envoi, lue, tentatives, destinataire_id, reservation_id FROM notifications WHERE id = $idNotif;"
    Check 'C3.24 La base refuse l''insertion d''un doublon (contrainte d''unicite)' ($essai -match 'duplicate|uk_notification|unique') "$essai"
} else { Ignorer 'C3.24 Contrainte d''unicite' 'notification de reference introuvable' }

# --- Rappel (2 heures avant)
if ($SansRappel) {
    Ignorer 'C3.25-29 Rappel avant reservation' 'option -SansRappel'
} else {
    $j6 = $jour.AddDays(5)
    $ra = Reserver $tEns $salle.id (Slot $j6 10) 60    # A : sera dans la fenetre des 2 h
    $rb = Reserver $tEtu $salle.id (Slot $j6 12) 60    # B : annulee avant d'entrer dans la fenetre
    $rc = Reserver $tEns $salle.id (Slot $j6 14) 60    # C : hors fenetre (dans 5 h)
    [void](Call 'DELETE' "/api/reservations/$($rb.Body.id)" $null $tEtu)
    Sql "UPDATE reservations SET date_debut = now() + interval '90 minutes', date_fin = now() + interval '150 minutes' WHERE id = $($ra.Body.id);" | Out-Null
    Sql "UPDATE reservations SET date_debut = now() + interval '90 minutes', date_fin = now() + interval '150 minutes' WHERE id = $($rb.Body.id);" | Out-Null
    Sql "UPDATE reservations SET date_debut = now() + interval '5 hours', date_fin = now() + interval '6 hours' WHERE id = $($rc.Body.id);" | Out-Null
    Write-Host 'Attente du traitement planifie (jusqu''a 2 minutes)...'
    $recu = Attendre { (NbNotif $tEns $ra.Body.id 'RAPPEL') -ge 1 } 120
    Check 'C3.25 Reservation qui commence dans moins de 2 h : rappel recu' $recu
    Write-Host 'Attente d''un second passage du traitement (70 s) pour verifier l''absence de doublon...'
    Start-Sleep -Seconds 70
    Check 'C3.26 Un meme rappel n''est pas envoye plusieurs fois' ((NbNotif $tEns $ra.Body.id 'RAPPEL') -eq 1)
    Check 'C3.27 Une reservation annulee ne recoit pas de rappel' ((NbNotif $tEtu $rb.Body.id 'RAPPEL') -eq 0)
    Check 'C3.28 Une reservation a plus de 2 h ne recoit pas encore de rappel' ((NbNotif $tEns $rc.Body.id 'RAPPEL') -eq 0)
    Check 'C3.29 Le rappel ne va qu''au titulaire' ((NbNotif $tEtu $ra.Body.id 'RAPPEL') -eq 0)
}

# --- Support
$supports = @()
foreach ($t in @($tAdmin, $tEns, $tEtu, $tSup)) { $supports += , (Call 'GET' '/api/support' $null $t) }
Check 'C3.30 Le contact du technicien est visible pour les 4 roles' (@($supports | Where-Object { $_.Status -eq 200 -and $_.Body.nomTechnicien -and $_.Body.telephone }).Count -eq 4)
Check 'C3.31 Les coordonnees sont identiques pour tous les roles' (@($supports | ForEach-Object { $_.Text } | Sort-Object -Unique).Count -eq 1)
Check 'C3.32 Sans jeton -> 401' ((Call 'GET' '/api/support').Status -eq 401)

# --- Invariant global du stock
Section 'Invariant global'
$final = @((Call 'GET' '/api/stock' $null $tSup).Body)
Check 'INV.01 Aucun article n''a un stock negatif' (@($final | Where-Object { $_.quantiteDisponible -lt 0 }).Count -eq 0)
Check 'INV.02 Aucun article n''a un disponible superieur au total' (@($final | Where-Object { $_.quantiteDisponible -gt $_.quantiteTotale }).Count -eq 0)

}
finally {
    Write-Host ''
    Write-Host 'Nettoyage des reservations de test...' -ForegroundColor DarkGray
    Nettoyer
}

# ------------------------------------------------------------------ bilan

if ($mat -and $art) {
    $apres = Dispo $art.id $tSup
    Check 'INV.03 Apres nettoyage, l''article de concurrence est revenu a 3' ($apres -eq 3) "disponible = $apres"
}
if ($mat) {
    $apresMat = Dispo $mat.id $tSup
    Check 'INV.04 Apres nettoyage, l''article de test est revenu a son stock initial' ($apresMat -eq $d0) "disponible = $apresMat, initial = $d0"
}

Write-Host ''
$couleur = 'Green'
if ($script:ko -gt 0) { $couleur = 'Red' }
Write-Host "==== RESULTAT : $($script:ok) reussis, $($script:ko) echoues, $($script:ignores) ignores ====" -ForegroundColor $couleur
$script:resultats | Export-Csv -Path 'rapport-tests-api.csv' -NoTypeInformation -Encoding UTF8
Write-Host 'Rapport ecrit dans rapport-tests-api.csv'
if ($script:ko -gt 0) { exit 1 }