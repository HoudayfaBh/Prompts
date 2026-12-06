#!/bin/zsh
# Each look's pieces on their own, laid flat. usage: ./pieces.sh test|all|<fn>
cd "${0:A:h}"
LAY='Photorealistic product photograph for the online shop of a quiet, contemporary menswear label: one single item with nobody wearing it, no person, no mannequin, no hanger. Soft, even, daylight-balanced studio light from one very large softbox on the upper left: gentle shading in the folds, no hard shadows. True-to-life colour, matte, not HDR. The weave and surface of the material is finely visible. Completely plain: no logos, no text, no labels, no branding. The whole item is in the picture with clear margin on every side, nothing cropped.'
FLAT='It is laid perfectly flat and photographed from directly above, neatly arranged and symmetrical, pressed, with a few natural soft creases.'
CUT='Isolated on a fully transparent background: no surface, no backdrop, no cast shadow.'
p() { ./gen.sh $1 $2 2k gen/$3.png 1 "$LAY $4 $CUT" }

coat_coat()   { p p_coat_coat 2:3 m_coat "The item: exactly the long charcoal-grey wool and cashmere car coat worn by the man in the reference image: the same cloth, colour, raglan sleeves, collar and concealed fly front. $FLAT The coat is closed, the sleeves lying straight down close to its sides." }
coat_knit()   { p p_coat_knit 1:1 m_coat "The item: exactly the fine ecru merino crew-neck sweater worn under the coat by the man in the reference image: the same colour and knit, with ribbed collar, cuffs and hem. $FLAT The sleeves lie angled slightly away from the body." }
coat_trs()    { p p_coat_trs 2:3 m_coat "The item: exactly the wide pleated trousers in muted olive wool worn by the man in the reference image: the same cloth and colour, double pleats, belt loops, a button waistband. $FLAT The legs lie straight and parallel, full length." }
coat_shoe()   { p p_coat_shoe 3:2 m_coat "The item: one pair of exactly the polished black leather derby shoes worn by the man in the reference image, with black laces and a leather sole. The pair stands side by side seen from the side at a slight three-quarter angle, toes pointing to the left, the nearer shoe in full profile." }

shirt_shirt() { p p_shirt_shirt 1:1 m_shirt "The item: exactly the muted olive-green brushed-cotton overshirt worn by the man in the reference image: the same cloth, colour, collar, two patch chest pockets and brown horn buttons. $FLAT The overshirt is buttoned closed, the sleeves lying angled slightly away from the body." }
shirt_tee()   { p p_shirt_tee 1:1 m_shirt "The item: exactly the heavyweight ivory cotton T-shirt worn under the overshirt by the man in the reference image: the same colour and thick jersey, a ribbed crew neck, short wide sleeves, a boxy cut. $FLAT" }
shirt_trs()   { p p_shirt_trs 2:3 m_shirt "The item: exactly the wide-leg trousers in charcoal-grey wool flannel worn by the man in the reference image: the same cloth and colour, a clean waistband with belt loops, a single pleat. $FLAT The legs lie straight and parallel, full length." }
shirt_shoe()  { p p_shirt_shoe 3:2 m_shirt "The item: one pair of exactly the minimal off-white leather sneakers worn by the man in the reference image, with off-white laces and plain off-white soles. The pair stands side by side seen from the side at a slight three-quarter angle, toes pointing to the left, the nearer shoe in full profile." }

knit_knit()   { p p_knit_knit 1:1 m_knit "The item: exactly the oversized ivory fisherman-rib wool crew-neck sweater worn by the man in the reference image: the same colour, the same deep rib knit, dropped shoulders. $FLAT The sleeves lie angled slightly away from the body." }
knit_trs()    { p p_knit_trs 2:3 m_knit "The item: exactly the wide pleated trousers in ecru wool worn by the man in the reference image: the same cloth and colour, double pleats, belt loops, a sharp pressed crease. $FLAT The legs lie straight and parallel, full length." }
knit_shoe()   { p p_knit_shoe 3:2 m_knit "The item: one pair of exactly the dark brown suede penny loafers worn by the man in the reference image, with a leather sole. The pair stands side by side seen from the side at a slight three-quarter angle, toes pointing to the left, the nearer shoe in full profile." }
knit_bag()    { p p_knit_bag 1:1 m_knit "The item: exactly the charcoal-grey heavy canvas tote bag with dark leather handles carried by the man in the reference image. It stands upright, seen straight on from the front, empty but holding its shape, the two handles standing up." }

suit_jkt()    { p p_suit_jkt 1:1 m_suit "The item: exactly the relaxed unstructured double-breasted suit jacket in warm bark-brown wool worn by the man in the reference image: the same cloth, colour, peak lapels and buttons. $FLAT The jacket is buttoned closed, the sleeves lying straight down close to its sides." }
suit_trs()    { p p_suit_trs 2:3 m_suit "The item: exactly the wide pleated trousers in warm bark-brown wool worn by the man in the reference image: the same cloth and colour as his jacket, double pleats, belt loops. $FLAT The legs lie straight and parallel, full length." }
suit_polo()   { p p_suit_polo 1:1 m_suit "The item: exactly the ivory fine-knit polo shirt worn under the jacket by the man in the reference image: the same colour and knit, a soft open collar with no buttons, long sleeves with ribbed cuffs, a ribbed hem. $FLAT The sleeves lie angled slightly away from the body." }
suit_shoe()   { p p_suit_shoe 3:2 m_suit "The item: one pair of exactly the black leather loafers worn by the man in the reference image, with a leather sole. The pair stands side by side seen from the side at a slight three-quarter angle, toes pointing to the left, the nearer shoe in full profile." }

chore_jkt()   { p p_chore_jkt 1:1 m_chore "The item: exactly the boxy chore jacket in unbleached ecru cotton canvas worn by the man in the reference image: the same cloth, colour, collar, three patch pockets and dark buttons. $FLAT The jacket is buttoned closed, the sleeves lying angled slightly away from the body." }
chore_roll()  { p p_chore_roll 1:1 m_chore "The item: exactly the charcoal-grey merino roll-neck sweater worn under the jacket by the man in the reference image: the same colour and fine knit, a folded roll collar, ribbed cuffs and hem. $FLAT The sleeves lie angled slightly away from the body." }
chore_trs()   { p p_chore_trs 2:3 m_chore "The item: exactly the straight, wide fatigue trousers in muted olive cotton twill worn by the man in the reference image: the same cloth and colour, the same patch pockets on the front of the thighs, belt loops, a button waistband. $FLAT The legs lie straight and parallel, full length." }
chore_shoe()  { p p_chore_shoe 3:2 m_chore "The item: one pair of exactly the dark brown suede lace-up boots worn by the man in the reference image, ankle height, with a rubber sole. The pair stands side by side seen from the side at a slight three-quarter angle, toes pointing to the left, the nearer boot in full profile." }

case $1 in
  test) coat_coat ;;
  coat) coat_knit & coat_trs & coat_shoe & wait ;;
  shirt) shirt_shirt & shirt_tee & shirt_trs & shirt_shoe & wait ;;
  knit) knit_knit & knit_trs & knit_shoe & knit_bag & wait ;;
  suit) suit_jkt & suit_trs & suit_polo & suit_shoe & wait ;;
  chore) chore_jkt & chore_roll & chore_trs & chore_shoe & wait ;;
  *) $1 ;;
esac
