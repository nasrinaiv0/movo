"""Apple builder identity shared by runner selection and compiled-product checks."""
VERSION = '27.2'
BUILD = '27B52'


def matches_xcode(output):
    return output.strip().splitlines() == [f'Xcode {VERSION}', f'Build version {BUILD}']


def matches_product(info, platform):
    return info.get('DTXcodeBuild') == BUILD and info.get('DTSDKName') == platform + VERSION
