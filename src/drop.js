// Heights in pastry widths. At the release angle the low corner of
// the pressed rim is 0.182 below the centre of mass. The sound, wave and
// spray share its intersection with the oil on the parabolic drop.
export const releaseTime=4.732;
export const fallTime=.241;
export const releaseHeight=portrait=>portrait ? .48 : .365;
export const contactTime=portrait=>releaseTime+fallTime*Math.sqrt(1-.182/releaseHeight(portrait));

