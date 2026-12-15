#!/bin/bash
# Report 5: role-based access control on Linux. Needs root: sudo bash rbac_demo.sh
set -e
D=/tmp/rbac
for g in doctors nurses admins; do groupadd -f $g; done
id dr_ahmad    &>/dev/null || useradd -M -g doctors dr_ahmad
id nurse_sara  &>/dev/null || useradd -M -g nurses  nurse_sara
id admin_omar  &>/dev/null || useradd -M -g admins  admin_omar

mkdir -p $D/records
echo "Patient: Ahmad Ali | Dx: Hypertension" > $D/records/patient1.txt
chown root:doctors $D/records $D/records/patient1.txt
chmod 770 $D/records
chmod 660 $D/records/patient1.txt
ls -ld $D/records; ls -l $D/records

echo; echo "dr_ahmad (doctor) READ:";   su -s /bin/bash dr_ahmad   -c "cat $D/records/patient1.txt" 2>&1 || true
echo "dr_ahmad (doctor) WRITE:";       su -s /bin/bash dr_ahmad   -c "echo 'Plan: follow-up' >> $D/records/patient1.txt && echo OK-written" 2>&1 || true
echo "nurse_sara (nurse) READ:";       su -s /bin/bash nurse_sara -c "cat $D/records/patient1.txt" 2>&1 || true
echo "admin_omar (admin) READ:";       su -s /bin/bash admin_omar -c "cat $D/records/patient1.txt" 2>&1 || true
